"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const DFLUID_DOMAIN = "dfluid.kr";
export const DFLUID_EMAIL_REGEX = /^[a-z0-9._-]+@dfluid\.kr$/;

/** True when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are configured at build time. */
export const supabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseEnabled || typeof window === "undefined") return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}

/**
 * Accepts either a local Mailplug ID ("kang") or full email ("kang@dfluid.kr")
 * and returns a normalized lowercase `@dfluid.kr` address, or null if invalid.
 */
export function normalizeDfluidEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  const candidate = trimmed.includes("@") ? trimmed : `${trimmed}@${DFLUID_DOMAIN}`;
  if (!DFLUID_EMAIL_REGEX.test(candidate)) return null;
  return candidate;
}

export function extractDfluidId(email: string): string {
  const lower = email.trim().toLowerCase();
  return lower.endsWith(`@${DFLUID_DOMAIN}`) ? lower.slice(0, -(DFLUID_DOMAIN.length + 1)) : lower;
}
