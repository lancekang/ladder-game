"use client";

import { useState } from "react";
import { SquadSwitcher } from "@/components/squad-switcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_NAME_LENGTH, MIN_PLAYERS, mascotAt } from "@/lib/constants";
import {
  type ActionResult,
  MIXED_SQUAD_ID,
  addRosterMember,
  getActiveDefaultPlayers,
  getActiveSquadLabel,
  isDefaultRoster,
  removeRosterMember,
  restoreDefaultRoster,
  rosterStore,
  useMasterRoster,
  useRoster,
  useSquadState,
} from "@/lib/roster";

interface RosterBoxProps {
  /** Locks every control (e.g. while an animation is running). */
  disabled?: boolean;
  /** Receives the result message of add / remove / restore / switch. */
  onMessage: (msg: string, error: boolean) => void;
  /** Called with the new roster after a successful change or squad switch. */
  onChange?: (roster: string[]) => void;
  /** Replaces the default chip list (the race uses animal pickers instead). */
  children?: (helpers: { remove: (name: string) => void; canRemove: boolean }) => React.ReactNode;
}

/** Shared participant list with squad switcher and add / remove / restore controls. */
export function RosterBox({ disabled = false, onMessage, onChange, children }: RosterBoxProps) {
  const state = useSquadState();
  const roster = useRoster();
  const master = useMasterRoster();
  const [adding, setAdding] = useState(false);
  const canRemove = roster.length > MIN_PLAYERS && !disabled;
  const squadLabel = getActiveSquadLabel(state);
  const isMixed = state.activeSquadId === MIXED_SQUAD_ID;
  const showRestore = !isMixed && !isDefaultRoster(master);
  const defaultCount = getActiveDefaultPlayers().length;

  const handle = (r: ActionResult) => {
    onMessage(r.msg, !r.ok);
    if (r.ok) onChange?.(rosterStore.get());
  };
  const remove = (name: string) => handle(removeRosterMember(name));

  return (
    <div className="rounded-2xl border-[1.5px] border-well-line bg-well p-3">
      <SquadSwitcher
        disabled={disabled}
        compact
        className="mb-2.5"
        onSwitch={(names, msg) => {
          onMessage(msg, false);
          onChange?.(names);
        }}
        onError={(msg) => onMessage(msg, true)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-[13px] text-foreground">
          {squadLabel} ({roster.length}명)
        </strong>
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="soft"
            className="h-9 px-3"
            disabled={disabled}
            onClick={() => setAdding((v) => !v)}
            aria-expanded={adding}
          >
            {adding ? "닫기" : "+ 추가"}
          </Button>
          {showRestore && (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => handle(restoreDefaultRoster())}
              className="h-9 border-primary-line bg-field px-2.5 text-xs text-subtle"
            >
              기본 {defaultCount}명
            </Button>
          )}
        </div>
      </div>

      {children ? (
        children({ remove, canRemove })
      ) : (
        <div role="group" aria-label="참가자 목록" className="mt-2.5 grid grid-cols-2 gap-2 md:grid-cols-1">
          {roster.map((name, idx) => (
            <span
              key={name}
              className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg border-[1.5px] border-primary-line bg-field py-1 pr-1.5 pl-3 text-[13px] font-bold text-foreground"
            >
              <span className="min-w-0 break-words">
                {mascotAt(idx)} {name}
              </span>
              <RemoveButton name={name} disabled={!canRemove} onClick={() => remove(name)} />
            </span>
          ))}
        </div>
      )}

      {adding && (
        <AddPlayerForm
          disabled={disabled}
          onResult={handle}
          className="mt-2.5 border-t border-dashed border-input pt-2.5"
        />
      )}
    </div>
  );
}

/** Name input plus one-tap chips for excluded members of the active squad. */
export function AddPlayerForm({
  disabled = false,
  onResult,
  className,
}: {
  disabled?: boolean;
  onResult: (r: ActionResult, name: string) => void;
  className?: string;
}) {
  const roster = useRoster();
  const master = useMasterRoster();
  const [draft, setDraft] = useState("");
  const missing = master.filter((n) => !roster.includes(n));
  const add = (name: string) => {
    const r = addRosterMember(name);
    onResult(r, name.trim());
    return r.ok;
  };
  const submit = () => {
    if (add(draft)) setDraft("");
  };

  return (
    <div className={className}>
      {missing.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {missing.map((name) => (
            <Button
              key={name}
              variant="secondary"
              className="h-8 rounded-lg border border-primary-line px-3 text-xs"
              disabled={disabled}
              onClick={() => add(name)}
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
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="h-10 bg-field text-base md:text-sm"
        />
        <Button variant="soft" className="h-10 px-4" disabled={disabled} onClick={submit}>
          추가
        </Button>
      </div>
    </div>
  );
}

/** Small "−" chip button; the invisible ::after extends the tap target to ~44px. */
export function RemoveButton({ name, disabled, onClick }: { name: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${name} 오늘만 제외`}
      title="오늘의 참가자에서만 제외합니다"
      disabled={disabled}
      onClick={onClick}
      className="relative flex size-6 items-center justify-center rounded-full border border-danger bg-danger-soft text-sm leading-none text-danger after:absolute after:-inset-2.5 after:content-[''] hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-45"
    >
      −
    </button>
  );
}
