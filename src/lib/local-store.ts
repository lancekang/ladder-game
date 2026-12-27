"use client";

import { useSyncExternalStore } from "react";

export interface LocalStore<T> {
  get(): T;
  set(value: T): void;
  update(fn: (prev: T) => T): void;
  subscribe(listener: () => void): () => void;
  /** Value used during prerender / before hydration. */
  getServerSnapshot(): T;
}

/**
 * A tiny JSON-in-localStorage store usable with useSyncExternalStore.
 *
 * - Snapshots are cached by raw string so React gets a stable reference.
 * - Falls back to an in-memory value when storage is unavailable (private mode,
 *   quota errors), matching the original app's behaviour.
 * - Syncs across tabs through the `storage` event.
 */
export function createLocalStore<T>(key: string, parse: (raw: unknown) => T, fallback: () => T): LocalStore<T> {
  let fallbackValue: T | undefined;
  let memory: T | undefined;
  let cache: { raw: string; value: T } | undefined;
  // True while the latest set() could not be written (quota, private mode):
  // storage then holds an older value, so the in-memory copy wins.
  let unsaved = false;
  const listeners = new Set<() => void>();

  const getFallback = () => (fallbackValue ??= fallback());

  function get(): T {
    if (unsaved && memory !== undefined) return memory;
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      return memory ?? getFallback();
    }
    if (raw === null) return memory ?? getFallback();
    if (cache && cache.raw === raw) return cache.value;
    let value: T;
    try {
      value = parse(JSON.parse(raw));
    } catch {
      value = getFallback();
    }
    cache = { raw, value };
    return value;
  }

  function notify() {
    listeners.forEach((l) => l());
  }

  function set(value: T) {
    memory = value;
    const raw = JSON.stringify(value);
    cache = { raw, value };
    try {
      window.localStorage.setItem(key, raw);
      unsaved = false;
    } catch {
      /* storage unavailable: keep the in-memory copy */
      unsaved = true;
    }
    notify();
  }

  function onStorage(e: StorageEvent) {
    if (e.key !== key && e.key !== null) return;
    // Another tab wrote this key, so storage is current again.
    unsaved = false;
    notify();
  }

  function subscribe(listener: () => void) {
    if (listeners.size === 0) window.addEventListener("storage", onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  }

  return {
    get,
    set,
    update: (fn) => set(fn(get())),
    subscribe,
    getServerSnapshot: getFallback,
  };
}

/** A non-persistent store with the same interface (state shared across client navigations). */
export function createMemoryStore<T>(initial: () => T): LocalStore<T> {
  let value: T | undefined;
  let serverValue: T | undefined;
  const listeners = new Set<() => void>();
  const get = () => (value ??= initial());
  const set = (next: T) => {
    value = next;
    listeners.forEach((l) => l());
  };
  return {
    get,
    set,
    update: (fn) => set(fn(get())),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getServerSnapshot: () => (serverValue ??= initial()),
  };
}

export function useStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot);
}
