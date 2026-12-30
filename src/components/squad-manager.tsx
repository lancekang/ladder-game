"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Pencil, Plus, RotateCcw, Shuffle, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/confirm-dialog";
import { MemberFormDialog, MixedLineupDialog, SquadFormDialog } from "@/components/squad-dialogs";
import { MAX_PLAYERS, MIN_PLAYERS, colorAt, type Squad } from "@/lib/constants";
import { updateMemberWithRefs } from "@/lib/member-refs";
import {
  MIXED_SQUAD_ID,
  createMember,
  createSquad,
  deleteMemberById,
  deleteSquad,
  getActiveSquadLabel,
  isDefaultSquads,
  restoreDefaultSquads,
  setActiveSquad,
  setMixedMembers,
  updateSquad,
  useSquadState,
  type MemberWithSquad,
} from "@/lib/roster";
import { cn } from "@/lib/utils";

/** Last two Hangul characters match the user's team avatar convention (e.g. 강영준 -> 영준). */
function avatarLabel(name: string): string {
  const clean = name.trim();
  if (clean.length >= 3) return clean.slice(-2);
  return clean || "?";
}

function avatarColorIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash;
}

export default function SquadManager() {
  const state = useSquadState();
  const totalMembers = state.squads.reduce((sum, s) => sum + s.members.length, 0);
  const activeLabel = getActiveSquadLabel(state);
  const isMixedActive = state.activeSquadId === MIXED_SQUAD_ID;
  const usingDefaults = isDefaultSquads(state.squads);

  const [squadModal, setSquadModal] = useState<{ mode: "create" | "edit"; squad?: Squad } | null>(null);
  const [memberModal, setMemberModal] = useState<{
    mode: "create" | "edit";
    squadId: string;
    member?: MemberWithSquad;
  } | null>(null);
  const [mixedOpen, setMixedOpen] = useState(false);

  const handleActivate = (squad: Squad) => {
    const res = setActiveSquad(squad.id);
    if (res.ok) toast.success(res.msg);
    else toast.error(res.msg);
  };

  const handleDeleteSquad = async (squad: Squad) => {
    const ok = await askConfirm({
      title: `'${squad.name}' 스쿼드를 삭제할까요?`,
      description:
        squad.members.length > 0
          ? `소속 멤버 ${squad.members.length}명이 함께 삭제됩니다. (토스트에서 실행 취소 가능)`
          : "빈 스쿼드를 목록에서 제거합니다. (토스트에서 실행 취소 가능)",
      confirmLabel: "삭제",
      cancelLabel: "취소",
    });
    if (!ok) return;
    const res = deleteSquad(squad.id);
    if (!res.ok) toast.error(res.msg);
  };

  const handleDeleteMember = async (member: MemberWithSquad) => {
    const ok = await askConfirm({
      title: `${member.name} 님을 삭제할까요?`,
      description: `'${member.squadName}' 명단에서 제거되며 게임 참가자에도 반영됩니다. (토스트에서 실행 취소 가능)`,
      confirmLabel: "삭제",
      cancelLabel: "취소",
    });
    if (!ok) return;
    const res = deleteMemberById(member.id);
    if (!res.ok) toast.error(res.msg);
  };

  const handleRestoreDefaults = async () => {
    const ok = await askConfirm({
      title: "기본 스쿼드로 복원할까요?",
      description: "플로우·코어·싱크 3개 스쿼드(15명) 구성으로 되돌립니다. (토스트에서 실행 취소 가능)",
      confirmLabel: "복원",
      cancelLabel: "취소",
    });
    if (ok) restoreDefaultSquads();
  };

  return (
    <div className="space-y-4">
      <div className="ink-box rounded-2xl bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                prefetch={false}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-control bg-field px-2.5 text-xs font-bold text-foreground hover:bg-muted md:hidden"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                홈
              </Link>
              <h1 className="flex items-center gap-2 text-lg font-black md:text-2xl">
                <Users className="size-5 text-primary" aria-hidden />
                스쿼드 · 멤버 관리
              </h1>
            </div>
            <p className="text-xs leading-relaxed text-subtle md:text-[13px]">
              스쿼드 <strong className="tabular-nums text-foreground">{state.squads.length}개</strong> · 전체 멤버{" "}
              <strong className="tabular-nums text-foreground">{totalMembers}명</strong> · 현재 게임 참가:{" "}
              <strong className="text-foreground">{activeLabel}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="soft"
              className="min-h-11 px-3.5 text-xs font-bold sm:text-[13px]"
              onClick={() => setSquadModal({ mode: "create" })}
            >
              <Plus className="size-4" aria-hidden />
              새 스쿼드
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 bg-field px-3.5 text-xs font-bold sm:text-[13px]"
              onClick={() => setMixedOpen(true)}
            >
              <Shuffle className="size-4" aria-hidden />
              스쿼드 섞어 뽑기
            </Button>
            {!usingDefaults && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 bg-field px-3 text-xs font-bold text-subtle"
                onClick={() => void handleRestoreDefaults()}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                기본 복원
              </Button>
            )}
          </div>
        </div>

        {isMixedActive && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary-line bg-muted px-3 py-2.5 text-xs">
            <span className="font-bold text-foreground">
              ✨ 현재 직접 조합 적용 중 ({state.mixedNames.length}명):{" "}
              <span className="font-semibold text-subtle">{state.mixedNames.join(" · ")}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-9 bg-field text-xs font-bold"
              onClick={() => setMixedOpen(true)}
            >
              조합 수정
            </Button>
          </div>
        )}
      </div>

      <section
        aria-label="스쿼드 목록"
        className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {state.squads.map((squad) => {
          const isActive = state.activeSquadId === squad.id;
          const tooSmall = squad.members.length < MIN_PLAYERS;
          const overGameLimit = squad.members.length > MAX_PLAYERS;
          return (
            <article
              key={squad.id}
              className={cn(
                "ink-box flex flex-col rounded-2xl bg-card p-4 transition-colors",
                isActive && "border-primary ring-2 ring-primary/35",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-black tracking-tight break-words text-foreground">
                    {squad.name}
                  </h2>
                  {squad.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-subtle">{squad.description}</p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label={`${squad.name} 스쿼드 수정`}
                    title="스쿼드 수정"
                    onClick={() => setSquadModal({ mode: "edit", squad })}
                    className="grid size-10 place-items-center rounded-lg border border-control bg-field text-subtle hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={state.squads.length <= 1}
                    aria-label={`${squad.name} 스쿼드 삭제`}
                    title={state.squads.length <= 1 ? "최소 1개의 스쿼드는 남겨 두어야 해요" : "스쿼드 삭제"}
                    onClick={() => void handleDeleteSquad(squad)}
                    className="grid size-10 place-items-center rounded-lg border border-control bg-field text-subtle hover:border-danger-line hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-foreground">
                  <span>
                    소속 멤버{" "}
                    <strong className="text-sm text-primary tabular-nums">{squad.members.length}</strong>
                  </span>
                  {tooSmall && (
                    <span className="rounded-sm border border-warn-line bg-warn-soft px-1.5 py-0.5 text-[11px] text-warn-ink">
                      게임 2명+ 필요
                    </span>
                  )}
                  {overGameLimit && (
                    <span className="rounded-sm border border-warn-line bg-warn-soft px-1.5 py-0.5 text-[11px] text-warn-ink">
                      게임 상위 {MAX_PLAYERS}명
                    </span>
                  )}
                </div>

                {isActive ? (
                  <span className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-ink bg-primary px-2.5 text-xs font-extrabold text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]">
                    <Check className="size-3.5" strokeWidth={2.8} aria-hidden />
                    게임 적용 중
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={tooSmall}
                    onClick={() => handleActivate(squad)}
                    className="min-h-9 bg-field px-2.5 text-xs font-bold"
                  >
                    게임에 적용
                  </Button>
                )}
              </div>

              {squad.members.length === 0 ? (
                <p className="my-4 rounded-lg bg-well px-3 py-5 text-center text-xs text-subtle">
                  아직 소속 멤버가 없어요. 아래 버튼으로 추가해 보세요.
                </p>
              ) : (
                <ul className="mt-3 space-y-2" aria-label={`${squad.name} 멤버 목록`}>
                  {squad.members.map((member) => {
                    const bg = colorAt(avatarColorIndex(member.name));
                    const withSquad: MemberWithSquad = {
                      ...member,
                      squadId: squad.id,
                      squadName: squad.name,
                    };
                    return (
                      <li
                        key={member.id}
                        className="flex min-h-12 items-center gap-2.5 rounded-lg border border-border bg-field px-2.5 py-2"
                      >
                        <span
                          aria-hidden
                          className="grid size-9 shrink-0 place-items-center rounded-lg text-[11px] font-black tracking-tight shadow-[0_2px_0_#0002]"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${bg} 64%, var(--arena-well))`,
                            color: "var(--arena-ink)",
                          }}
                        >
                          {avatarLabel(member.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold break-words text-foreground">
                              {member.name}
                            </span>
                            {member.isLead && (
                              <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[11px] leading-none font-extrabold text-secondary-foreground">
                                리더
                              </span>
                            )}
                          </div>
                          {member.role && (
                            <p className="truncate text-xs text-subtle">{member.role}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            aria-label={`${member.name} 수정`}
                            title="정보 수정 · 스쿼드 이동"
                            onClick={() =>
                              setMemberModal({
                                mode: "edit",
                                squadId: squad.id,
                                member: withSquad,
                              })
                            }
                            className="grid size-10 place-items-center rounded-lg border border-transparent text-subtle hover:border-control hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label={`${member.name} 삭제`}
                            title="멤버 삭제"
                            onClick={() => void handleDeleteMember(withSquad)}
                            className="grid size-10 place-items-center rounded-lg border border-transparent text-subtle hover:border-danger-line hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Button
                type="button"
                variant="soft"
                className="mt-3 min-h-11 w-full font-bold"
                onClick={() => setMemberModal({ mode: "create", squadId: squad.id })}
              >
                <Plus className="size-4" aria-hidden />
                멤버 추가
              </Button>
            </article>
          );
        })}
      </section>

      <SquadFormDialog
        open={Boolean(squadModal)}
        mode={squadModal?.mode ?? "create"}
        initial={squadModal?.squad}
        onClose={() => setSquadModal(null)}
        onSubmit={({ name, description }) =>
          squadModal?.mode === "edit" && squadModal.squad
            ? updateSquad(squadModal.squad.id, { name, description })
            : createSquad({ name, description })
        }
      />

      <MemberFormDialog
        open={Boolean(memberModal)}
        mode={memberModal?.mode ?? "create"}
        squads={state.squads}
        defaultSquadId={memberModal?.squadId ?? state.squads[0]?.id ?? ""}
        initial={memberModal?.member}
        onClose={() => setMemberModal(null)}
        onSubmit={({ squadId, name, role, isLead }) =>
          memberModal?.mode === "edit" && memberModal.member
            ? updateMemberWithRefs(memberModal.member.id, { squadId, name, role, isLead })
            : createMember({ squadId, name, role, isLead })
        }
      />

      <MixedLineupDialog
        open={mixedOpen}
        squads={state.squads}
        initialSelected={
          isMixedActive
            ? state.mixedNames
            : (state.squads.find((s) => s.id === state.activeSquadId)?.members.map((m) => m.name) ?? [])
        }
        onClose={() => setMixedOpen(false)}
        onSubmit={(names) => {
          const res = setMixedMembers(names);
          if (res.ok) toast.success(res.msg);
          return res;
        }}
      />
    </div>
  );
}
