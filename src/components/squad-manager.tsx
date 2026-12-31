"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Crown,
  KeyRound,
  Lock,
  LogIn,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/confirm-dialog";
import {
  MemberFormDialog,
  MixedLineupDialog,
  SquadFormDialog,
  SquadLeadersDialog,
} from "@/components/squad-dialogs";
import { openAuthDialog, useAuth } from "@/lib/auth";
import { MAX_PLAYERS, MIN_PLAYERS, colorAt, type Squad } from "@/lib/constants";
import { updateServerMemberWithRefs } from "@/lib/member-refs";
import {
  MIXED_SQUAD_ID,
  createServerMember,
  createServerSquad,
  deleteServerMember,
  deleteServerSquad,
  getActiveSquadLabel,
  loadServerSquads,
  setActiveSquad,
  setMixedMembers,
  setServerSquadLeader,
  updateServerSquad,
  useServerSquadStatus,
  useSquadState,
  type MemberWithSquad,
} from "@/lib/roster";
import { extractDfluidId } from "@/lib/supabase";
import { cn } from "@/lib/utils";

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
  const auth = useAuth();
  const serverStatus = useServerSquadStatus();
  const state = useSquadState();

  const [squadModal, setSquadModal] = useState<{ mode: "create" | "edit"; squad?: Squad } | null>(null);
  const [memberModal, setMemberModal] = useState<{
    mode: "create" | "edit";
    squadId: string;
    member?: MemberWithSquad;
  } | null>(null);
  const [leaderModalSquadId, setLeaderModalSquadId] = useState<string | null>(null);
  const [mixedOpen, setMixedOpen] = useState(false);

  if (auth.status === "loading" || (auth.isAuthenticated && serverStatus.status === "loading" && serverStatus.squads.length === 0)) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="ink-box h-24 animate-pulse rounded-2xl bg-card" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="ink-box h-72 animate-pulse rounded-2xl bg-card" />
          <div className="ink-box h-72 animate-pulse rounded-2xl bg-card" />
          <div className="ink-box h-72 animate-pulse rounded-2xl bg-card" />
        </div>
      </div>
    );
  }

  if (!auth.isAuthenticated) {
    return (
      <section className="ink-box mx-auto max-w-lg space-y-4 rounded-2xl bg-card p-6 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full border border-primary-line bg-secondary text-primary">
          <Lock className="size-5" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-black md:text-xl">스쿼드 리더 전용 페이지예요</h1>
          <p className="text-xs leading-relaxed text-subtle md:text-sm">
            스쿼드 및 멤버 관리는 <strong>@dfluid.kr</strong> 사내 메일 로그인 후 담당 스쿼드 리더 또는 마스터만 접근할 수 있어요.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Button
            type="button"
            variant="default"
            className="min-h-11 px-5 font-bold"
            onClick={() => openAuthDialog("스쿼드 관리 권한을 확인하려면 사내 메일로 로그인해 주세요.")}
          >
            <LogIn className="size-4" aria-hidden />
            사내 메일 로그인
          </Button>
          <Button asChild variant="outline" className="min-h-11 bg-field px-4 font-bold">
            <Link href="/" prefetch={false}>
              홈으로 돌아가기
            </Link>
          </Button>
        </div>
      </section>
    );
  }

  if (auth.migrationMissing) {
    return (
      <section className="ink-box mx-auto max-w-xl space-y-3 rounded-2xl bg-card p-6">
        <h1 className="flex items-center gap-2 text-lg font-black text-danger">
          <ShieldAlert className="size-5" aria-hidden />
          Supabase 권한 마이그레이션 적용이 필요해요
        </h1>
        <p className="text-xs leading-relaxed text-subtle md:text-sm">
          Supabase SQL Editor에서 <code>supabase/migrations/20261230000000_auth_squads_and_personal_ranking.sql</code>을 실행한 뒤 마스터 계정을 등록해 주세요.
        </p>
        <Button asChild variant="outline" className="min-h-11 bg-field font-bold">
          <Link href="/" prefetch={false}>
            홈으로 돌아가기
          </Link>
        </Button>
      </section>
    );
  }

  if (!auth.isLeader) {
    return (
      <section className="ink-box mx-auto max-w-lg space-y-4 rounded-2xl bg-card p-6 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full border border-warn-line bg-warn-soft text-warn-ink">
          <ShieldAlert className="size-5" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-black md:text-xl">스쿼드 리더 권한이 필요해요</h1>
          <p className="text-xs leading-relaxed text-subtle md:text-sm">
            현재 <strong>{auth.profile?.email}</strong> 계정으로 로그인되어 있어요.
            <br />
            스쿼드 · 멤버 관리는 마스터가 지정한 스쿼드 리더만 접근할 수 있습니다.
          </p>
        </div>
        <div className="flex justify-center pt-1">
          <Button asChild variant="outline" className="min-h-11 bg-field px-5 font-bold">
            <Link href="/" prefetch={false}>
              홈으로 돌아가기
            </Link>
          </Button>
        </div>
      </section>
    );
  }

  const totalMembers = state.squads.reduce((sum, s) => sum + s.members.length, 0);
  const activeLabel = getActiveSquadLabel(state);
  const isMixedActive = state.activeSquadId === MIXED_SQUAD_ID;
  const editableSquads = auth.isMaster
    ? state.squads
    : state.squads.filter((s) => auth.canManageSquad(s.id));
  const leaderModalSquad = leaderModalSquadId
    ? (state.squads.find((s) => s.id === leaderModalSquadId) ?? null)
    : null;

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
          ? `소속 멤버 ${squad.members.length}명과 리더 매핑이 함께 삭제됩니다.`
          : "빈 스쿼드를 서버 목록에서 제거합니다.",
      confirmLabel: "삭제",
      cancelLabel: "취소",
    });
    if (!ok) return;
    const res = await deleteServerSquad(squad.id);
    if (!res.ok) toast.error(res.msg);
  };

  const handleDeleteMember = async (member: MemberWithSquad) => {
    const ok = await askConfirm({
      title: `${member.name} 님을 삭제할까요?`,
      description: `'${member.squadName}' 공식 명단에서 제거되며 모든 구성원 화면에 반영됩니다.`,
      confirmLabel: "삭제",
      cancelLabel: "취소",
    });
    if (!ok) return;
    const res = await deleteServerMember(member.id);
    if (!res.ok) toast.error(res.msg);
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
              {auth.isMaster ? (
                <span className="inline-flex items-center gap-1 rounded-sm border border-warn-line bg-warn-soft px-2 py-0.5 text-xs font-black text-warn-ink">
                  <Crown className="size-3.5" aria-hidden />
                  마스터 권한 (전체 편집 · 리더 지정)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-sm border border-primary-line bg-secondary px-2 py-0.5 text-xs font-black text-secondary-foreground">
                  <KeyRound className="size-3.5" aria-hidden />
                  담당 스쿼드 편집 ({editableSquads.map((s) => s.name).join(", ")})
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-subtle md:text-[13px]">
              스쿼드 <strong className="tabular-nums text-foreground">{state.squads.length}개</strong> · 전체 멤버{" "}
              <strong className="tabular-nums text-foreground">{totalMembers}명</strong> · 이 브라우저 게임 참가:{" "}
              <strong className="text-foreground">{activeLabel}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {auth.isMaster && (
              <Button
                type="button"
                variant="soft"
                className="min-h-11 px-3.5 text-xs font-bold sm:text-[13px]"
                onClick={() => setSquadModal({ mode: "create" })}
              >
                <Plus className="size-4" aria-hidden />
                새 스쿼드
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="min-h-11 bg-field px-3.5 text-xs font-bold sm:text-[13px]"
              onClick={() => setMixedOpen(true)}
            >
              <Shuffle className="size-4" aria-hidden />
              스쿼드 섞어 뽑기
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 bg-field px-3 text-xs font-bold text-subtle"
              disabled={serverStatus.status === "loading"}
              onClick={() => void loadServerSquads()}
            >
              <RefreshCw className={cn("size-3.5", serverStatus.status === "loading" && "animate-spin")} aria-hidden />
              새로고침
            </Button>
          </div>
        </div>

        {!auth.isMaster && (
          <p className="mt-3 rounded-lg border border-primary-line bg-well px-3 py-2 text-xs text-subtle">
            💡 스쿼드 리더는 <strong>본인이 담당하는 스쿼드</strong>의 멤버 추가·수정·삭제만 할 수 있어요. 다른 스쿼드로의 멤버 이동이나 새 스쿼드 생성은 마스터에게 요청해 주세요.
          </p>
        )}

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
              className="min-h-10 bg-field text-xs font-bold"
              onClick={() => setMixedOpen(true)}
            >
              조합 수정
            </Button>
          </div>
        )}
      </div>

      {serverStatus.error && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-4 py-3 text-xs font-bold text-danger">
          {serverStatus.error}
        </p>
      )}

      <section
        aria-label="스쿼드 목록"
        className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {state.squads.map((squad) => {
          const isActive = state.activeSquadId === squad.id;
          const canEdit = auth.canManageSquad(squad.id);
          const tooSmall = squad.members.length < MIN_PLAYERS;
          const overGameLimit = squad.members.length > MAX_PLAYERS;
          const leaders = squad.leaderEmails ?? [];

          return (
            <article
              key={squad.id}
              className={cn(
                "ink-box flex flex-col rounded-2xl bg-card p-4 transition-colors",
                isActive && "border-primary ring-2 ring-primary/35",
                !canEdit && "opacity-90",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-lg font-black tracking-tight break-words text-foreground">
                      {squad.name}
                    </h2>
                    {canEdit && !auth.isMaster && (
                      <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                        내 담당
                      </span>
                    )}
                    {!canEdit && (
                      <span className="rounded-sm border border-border bg-well px-1.5 py-0.5 text-[10px] font-bold text-subtle">
                        읽기 전용
                      </span>
                    )}
                  </div>
                  {squad.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-subtle">{squad.description}</p>
                  )}
                </div>

                <div className="flex shrink-0 gap-1">
                  {auth.isMaster && (
                    <button
                      type="button"
                      aria-label={`${squad.name} 리더 권한 관리`}
                      title="스쿼드 리더 지정 · 해제 (마스터 전용)"
                      onClick={() => setLeaderModalSquadId(squad.id)}
                      className="grid size-10 place-items-center rounded-lg border border-control bg-field text-primary hover:bg-muted"
                    >
                      <KeyRound className="size-4" aria-hidden />
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={`${squad.name} 스쿼드 수정`}
                      title="스쿼드 정보 수정"
                      onClick={() => setSquadModal({ mode: "edit", squad })}
                      className="grid size-10 place-items-center rounded-lg border border-control bg-field text-subtle hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                  )}
                  {auth.isMaster && (
                    <button
                      type="button"
                      disabled={state.squads.length <= 1}
                      aria-label={`${squad.name} 스쿼드 삭제`}
                      title={state.squads.length <= 1 ? "최소 1개의 스쿼드는 남겨 두어야 해요" : "스쿼드 삭제 (마스터 전용)"}
                      onClick={() => void handleDeleteSquad(squad)}
                      className="grid size-10 place-items-center rounded-lg border border-control bg-field text-subtle hover:border-danger-line hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-subtle">담당 리더:</span>
                {leaders.length === 0 ? (
                  <span className="text-subtle">미지정</span>
                ) : (
                  leaders.map((email) => (
                    <span
                      key={email}
                      className="rounded-sm border border-primary-line bg-well px-1.5 py-0.5 font-bold text-foreground"
                    >
                      {extractDfluidId(email)}
                    </span>
                  ))
                )}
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
                  <span className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-ink bg-primary px-2.5 text-xs font-extrabold text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]">
                    <Check className="size-3.5" strokeWidth={2.8} aria-hidden />
                    게임 적용 중
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={tooSmall}
                    onClick={() => handleActivate(squad)}
                    className="min-h-10 bg-field px-2.5 text-xs font-bold"
                  >
                    게임에 적용
                  </Button>
                )}
              </div>

              {squad.members.length === 0 ? (
                <p className="my-4 rounded-lg bg-well px-3 py-5 text-center text-xs text-subtle">
                  {canEdit ? "아직 소속 멤버가 없어요. 아래 버튼으로 추가해 보세요." : "소속 멤버가 없어요."}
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
                                조직장
                              </span>
                            )}
                            {member.email && (
                              <span className="rounded-sm border border-border bg-well px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold text-subtle">
                                @{extractDfluidId(member.email)}
                              </span>
                            )}
                          </div>
                          {member.role && (
                            <p className="truncate text-xs text-subtle">{member.role}</p>
                          )}
                        </div>
                        {canEdit && (
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              aria-label={`${member.name} 수정`}
                              title={auth.isMaster ? "정보 수정 · 스쿼드 이동" : "멤버 정보 수정"}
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
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {canEdit && (
                <Button
                  type="button"
                  variant="soft"
                  className="mt-3 min-h-11 w-full font-bold"
                  onClick={() => setMemberModal({ mode: "create", squadId: squad.id })}
                >
                  <Plus className="size-4" aria-hidden />
                  멤버 추가
                </Button>
              )}
            </article>
          );
        })}
      </section>

      <SquadFormDialog
        open={Boolean(squadModal)}
        mode={squadModal?.mode ?? "create"}
        canEditName={auth.isMaster}
        initial={squadModal?.squad}
        onClose={() => setSquadModal(null)}
        onSubmit={({ name, description }) =>
          squadModal?.mode === "edit" && squadModal.squad
            ? updateServerSquad(squadModal.squad.id, { name, description })
            : createServerSquad({ name, description })
        }
      />

      <MemberFormDialog
        open={Boolean(memberModal)}
        mode={memberModal?.mode ?? "create"}
        squads={auth.isMaster ? state.squads : editableSquads}
        defaultSquadId={memberModal?.squadId ?? editableSquads[0]?.id ?? ""}
        canMoveSquad={auth.isMaster}
        initial={memberModal?.member}
        onClose={() => setMemberModal(null)}
        onSubmit={({ squadId, name, email, role, isLead }) =>
          memberModal?.mode === "edit" && memberModal.member
            ? updateServerMemberWithRefs(memberModal.member.id, { squadId, name, email, role, isLead })
            : createServerMember({ squadId, name, email, role, isLead })
        }
      />

      <SquadLeadersDialog
        open={Boolean(leaderModalSquad)}
        squad={leaderModalSquad}
        onClose={() => setLeaderModalSquadId(null)}
        onGrant={(squadId, idOrEmail) => setServerSquadLeader(squadId, idOrEmail, true)}
        onRevoke={(squadId, email) => setServerSquadLeader(squadId, email, false)}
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
