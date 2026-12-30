"use client";

import { useEffect } from "react";
import { flushPersonalScores } from "@/lib/personal-ranking";
import { supabaseEnabled } from "@/lib/supabase";

/** Retries queued official personal score uploads on load, when back online, and every minute. */
export function TeamSync() {
  useEffect(() => {
    if (!supabaseEnabled) return;
    const flush = () => void flushPersonalScores();
    flush();
    window.addEventListener("online", flush);
    const timer = setInterval(flush, 60_000);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(timer);
    };
  }, []);
  return null;
}
