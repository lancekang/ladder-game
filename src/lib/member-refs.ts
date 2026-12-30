"use client";

import { hostMapStore, hostPlanStore } from "./host";
import { renameAttendanceMember, updateMember, type ActionResult } from "./roster";
import { scoreStore, type ScoreEntry } from "./scores";

function renameRecord<T>(map: Record<string, T>, oldName: string, newName: string): Record<string, T> {
  if (!(oldName in map)) return map;
  const next = { ...map };
  if (!(newName in next)) next[newName] = next[oldName];
  delete next[oldName];
  return next;
}

/**
 * Updates a member and propagates any name change to local scores, attendance,
 * and monthly office-host assignments so history stays linked to that person.
 */
export function updateMemberWithRefs(
  memberId: string,
  patch: { name?: string; role?: string; isLead?: boolean; squadId?: string },
): ActionResult {
  const result = updateMember(memberId, patch);
  if (!result.ok || !result.oldName || !result.newName || result.oldName === result.newName) {
    return result;
  }

  const from = result.oldName;
  const to = result.newName;

  renameAttendanceMember(from, to);

  scoreStore.update((s) => ({
    ...s,
    activePlayer: s.activePlayer === from ? to : s.activePlayer,
    target: renameRecord<ScoreEntry>(s.target, from, to),
    timing: renameRecord<ScoreEntry>(s.timing, from, to),
    dice: renameRecord<ScoreEntry>(s.dice, from, to),
  }));

  hostMapStore.update((all) => {
    const next = { ...all };
    for (const [mKey, days] of Object.entries(all)) {
      let changed = false;
      const updated: Record<string, string> = {};
      for (const [dKey, name] of Object.entries(days)) {
        if (name === from) {
          updated[dKey] = to;
          changed = true;
        } else {
          updated[dKey] = name;
        }
      }
      if (changed) next[mKey] = updated;
    }
    return next;
  });

  hostPlanStore.update((plan) => {
    const next = { ...plan };
    for (const [mKey, entry] of Object.entries(plan)) {
      if (!entry.away.includes(from)) continue;
      next[mKey] = {
        ...entry,
        away: [...new Set(entry.away.map((n) => (n === from ? to : n)))],
      };
    }
    return next;
  });

  return result;
}
