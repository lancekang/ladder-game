"use client";

import { useEffect } from "react";
import { flushTeamScores } from "@/lib/team";
import { teamRankingEnabled } from "@/lib/supabase-rpc";

/** Retries queued team-score uploads on load, when back online, and every minute. */
export function TeamSync() {
  useEffect(() => {
    if (!teamRankingEnabled) return;
    const flush = () => void flushTeamScores();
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
