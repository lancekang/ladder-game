"use client";

import { useEffect } from "react";
import { ensureHolidaysForYear, useHostState } from "@/lib/host";

/** Keeps the KR public-holiday cache warm for the host month being viewed. */
export function HolidaySync() {
  const { year } = useHostState();
  useEffect(() => {
    void ensureHolidaysForYear(year);
    // A failed fetch ("오프라인") is retried when the connection comes back.
    const retry = () => void ensureHolidaysForYear(year);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [year]);
  return null;
}
