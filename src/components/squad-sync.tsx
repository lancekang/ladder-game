"use client";

import { useEffect } from "react";
import { initAuthListener } from "@/lib/auth";
import { bindPersonalRankingSync } from "@/lib/personal-ranking";
import { bindServerSquadSync, migrateLegacyRosterIfNeeded } from "@/lib/roster";

/** Bootstraps Supabase Auth session, server squad sync, and personal ranking sync on hydration. */
export function SquadSync() {
  useEffect(() => {
    migrateLegacyRosterIfNeeded();
    bindServerSquadSync();
    bindPersonalRankingSync();
    initAuthListener();
  }, []);
  return null;
}
