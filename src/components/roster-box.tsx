"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEFAULT_PLAYERS, MAX_NAME_LENGTH, MIN_PLAYERS, mascotAt } from "@/lib/constants";
import {
  type ActionResult,
  addRosterMember,
  isDefaultRoster,
  removeRosterMember,
  restoreDefaultRoster,
  rosterStore,
  useRoster,
} from "@/lib/roster";

interface RosterBoxProps {
  /** Locks every control (e.g. while an animation is running). */
  disabled?: boolean;
  /** Receives the result message of add / remove / restore. */
  onMessage: (msg: string, error: boolean) => void;
  /** Called with the new roster after a successful change. */
  onChange?: (roster: string[]) => void;
  /** Replaces the default chip list (the race uses animal pickers instead). */
  children?: (helpers: { remove: (name: string) => void; canRemove: boolean }) => React.ReactNode;
}

/** Shared participant list with add / remove / restore controls. */
export function RosterBox({ disabled = false, onMessage, onChange, children }: RosterBoxProps) {
  const roster = useRoster();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const canRemove = roster.length > MIN_PLAYERS && !disabled;
  const missing = DEFAULT_PLAYERS.filter((n) => !roster.includes(n));

  const handle = (r: ActionResult, after?: () => void) => {
    onMessage(r.msg, !r.ok);
    if (r.ok) {
      after?.();
      onChange?.(rosterStore.get());
    }
  };
  const remove = (name: string) => handle(removeRosterMember(name));
  const submit = () => handle(addRosterMember(draft), () => setDraft(""));

  return (
    <div className="mt-2.5 rounded-[14px] border-[1.5px] border-sand-line bg-sand p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-[13px] text-text">참가자 ({roster.length}명)</strong>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="pop" size="sm" disabled={disabled} onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
            {adding ? "닫기" : "+ 추가"}
          </Button>
          {!isDefaultRoster(roster) && (
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => handle(restoreDefaultRoster())}
              className="border-lavender-line bg-white text-[11px] text-[#5e526d]"
            >
              기본 {DEFAULT_PLAYERS.length}명
            </Button>
          )}
        </div>
      </div>

      {children ? (
        children({ remove, canRemove })
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="참가자 목록">
          {roster.map((name, idx) => (
            <span
              key={name}
              className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-lavender-line bg-white py-1 pr-2 pl-2.5 text-xs font-bold text-text"
            >
              <span>
                {mascotAt(idx)} {name}
              </span>
              <RemoveButton name={name} disabled={!canRemove} onClick={() => remove(name)} />
            </span>
          ))}
        </div>
      )}

      {adding && (
        <div className="mt-2.5 border-t border-dashed border-input pt-2.5">
          {missing.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {missing.map((name) => (
                <Button
                  key={name}
                  variant="secondary"
                  size="xs"
                  className="rounded-full border border-[#b19bc9]"
                  disabled={disabled}
                  onClick={() => handle(addRosterMember(name))}
                >
                  + {name}
                </Button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Input
              autoFocus
              value={draft}
              maxLength={MAX_NAME_LENGTH}
              placeholder="새 참가자 이름 입력"
              aria-label="새 참가자 이름"
              autoComplete="off"
              disabled={disabled}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              className="h-9 bg-white"
            />
            <Button variant="pop" className="h-9" disabled={disabled} onClick={submit}>
              추가
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RemoveButton({ name, disabled, onClick }: { name: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${name} 빼기`}
      disabled={disabled}
      onClick={onClick}
      className="rounded-full border border-rose-line bg-rose px-1.5 py-0.5 text-[11px] leading-tight text-danger hover:bg-[#ffd4cc] disabled:cursor-not-allowed disabled:opacity-45"
    >
      −
    </button>
  );
}
