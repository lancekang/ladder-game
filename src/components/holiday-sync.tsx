"use client";

import { useEffect } from "react";
import { ensureHolidaysForYear, useHostState } from "@/lib/host";

/** Keeps the KR public-holiday cache warm for the host month being viewed. */
export function HolidaySync() {
  const { year } = useHostState();
  useEffect(() => {
    void ensureHolidaysForYear(year);
  }, [year]);
  return null;
}
