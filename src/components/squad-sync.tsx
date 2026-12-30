"use client";

import { useEffect } from "react";
import { migrateLegacyRosterIfNeeded } from "@/lib/roster";

/** Migrates pre-squad localStorage rosters once after hydration. */
export function SquadSync() {
  useEffect(() => {
    migrateLegacyRosterIfNeeded();
  }, []);
  return null;
}
