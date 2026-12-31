"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, LogIn, LogOut, Trophy, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { openAuthDialog, signOutUser, useAuth } from "@/lib/auth";
import { GAMES } from "@/lib/content";
import { useStore } from "@/lib/local-store";
import { copyText, cue, favorites, historyStore, sound } from "@/lib/play";
import {
  addRosterMember,
  getActiveSquadLabel,
  getActiveSquadShortLabel,
  isDefaultRoster,
  restoreDefaultRoster,
  setPresent,
  useMasterRoster,
  useRoster,
  useSquadState,
} from "@/lib/roster";
import { SquadSwitcher } from "./squad-switcher";
import { ThemeMenu } from "./theme-menu";

export function SoundButton({ compact = false }: { compact?: boolean }) {
  const enabled = useStore(sound);
  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={compact ? "효과음" : undefined}
      title={enabled ? "효과음 끄기" : "효과음 켜기"}
      className={compact ? "grid size-11 shrink-0 place-items-center rounded-lg border border-control bg-card" : undefined}
      onClick={() => {
        const next = !enabled;
        sound.set(next);
        if (next) cue("tap");
      }}
    >
      {compact ? (enabled ? <Volume2 size={18} /> : <VolumeX size={18} />) : enabled ? "🔊 효과음 켜짐" : "🔇 효과음 꺼짐"}
    </button>
  );
}

export function Attendance() {
  const { isAuthenticated, isLeader } = useAuth();
  const state = useSquadState();
  const all = useMasterRoster();
  const players = useRoster();
  const shortLabel = getActiveSquadShortLabel(state);
  const fullLabel = getActiveSquadLabel(state);
  const combinedToday = [...new Set([...all, ...players])];
  const hasAdjustments = !isDefaultRoster(players);

  return (
    <details className="play-details">
      <summary>
        👥 {shortLabel} {players.length}/{all.length}명
      </summary>
      <div className="mt-2.5 space-y-2">
        <SquadSwitcher
          compact={false}
          onSwitch={(_names, msg) => toast.success(msg)}
          onError={(msg) => toast.error(msg)}
        />
        <p className="m-0! text-xs text-subtle">
          <b>{fullLabel}</b> 멤버를 누르면 <strong>오늘 이 기기에서만</strong> 제외돼요. 공식 스쿼드 DB는 변경되지 않습니다.
        </p>
      </div>
      <div className="play-actions mt-2">
        {combinedToday.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={players.includes(n)}
            disabled={players.includes(n) && players.length <= 2}
            onClick={() =>
              setPresent(
                players.includes(n)
                  ? players.filter((x) => x !== n)
                  : combinedToday.filter((x) => players.includes(x) || x === n),
              )
            }
          >
            {players.includes(n) ? "✓ " : ""}
            {n}
          </button>
        ))}
        <button type="button" onClick={() => setPresent(all)}>
          전원 참여
        </button>
        {hasAdjustments && (
          <button
            type="button"
            onClick={() => {
              const r = restoreDefaultRoster();
              if (r.ok) toast.success(r.msg);
            }}
          >
            {isAuthenticated ? "오늘 조정 초기화" : "기본 명단 복원"}
          </button>
        )}
      </div>
      <form
        className="play-actions"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const r = addRosterMember(String(new FormData(form).get("name") || ""));
          if (r.ok) {
            toast.success(r.msg);
            form.reset();
          } else toast.error(r.msg);
        }}
      >
        <input
          className="min-w-0 flex-1 rounded-lg bg-field px-3"
          required
          name="name"
          maxLength={20}
          placeholder={isAuthenticated ? "오늘만 함께할 임시 게스트 이름" : "새 참가자 이름 추가"}
          aria-label="임시 참가자 이름"
        />
        <button type="submit">{isAuthenticated ? "임시 추가" : "추가"}</button>
      </form>
      {isLeader && (
        <div className="play-actions">
          <Link href="/squads/" prefetch={false}>
            스쿼드 · 멤버 관리 →
          </Link>
        </div>
      )}
    </details>
  );
}

const isToday = (timestamp: number) => {
  const now = new Date();
  const d = new Date(timestamp);
  return now.getFullYear() === d.getFullYear() && now.getMonth() === d.getMonth() && now.getDate() === d.getDate();
};

export function HomeTools() {
  const recent = useStore(historyStore);
  const favs = useStore(favorites);
  const [todayOnly, setTodayOnly] = useState(false);
  const todayCount = recent.filter((r) => isToday(r.date)).length;
  const visible = todayOnly ? recent.filter((r) => isToday(r.date)) : recent;
  return (
    <section className="ink-box mb-4 rounded-2xl p-3 sm:p-4">
      <div className="play-actions">
        <Link className="cup-link" href="/cards" prefetch={false}>
          🃏 올스타 덱 아레나
        </Link>
        <Link href="/cup" prefetch={false}>
          🏆 미니 올림픽
        </Link>
        <Link href="/rankings" prefetch={false}>
          📊 공식 랭킹 보드
        </Link>
        <SoundButton />
        {GAMES.filter((g) => favs.includes(g.slug)).map((g) => (
          <Link key={g.slug} href={g.href} prefetch={false}>
            ★ {g.title}
          </Link>
        ))}
      </div>
      <div className="home-options mt-2 grid grid-cols-2 gap-2">
        <Attendance />
        <details className="play-details">
          <summary>
            🕘 오늘 {todayCount}건 <span className="hidden sm:inline">· 최근 {recent.length}건</span>
          </summary>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-subtle">
            <span>이 브라우저에 최근 60건까지 보관해요.</span>
            <button
              type="button"
              className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-control bg-field px-3 py-1 font-bold text-foreground"
              aria-pressed={todayOnly}
              onClick={() => setTodayOnly((v) => !v)}
            >
              {todayOnly ? "전체 보기" : "오늘만 보기"}
            </button>
          </div>
          <div className="mt-2 max-h-72 overflow-y-auto pr-1">
            {visible.length === 0 ? (
              <p className="text-sm text-subtle">
                {todayOnly ? "오늘 플레이한 기록이 아직 없어요." : "아직 플레이 기록이 없어요."}
              </p>
            ) : (
              visible.map((r, i) => (
                <div key={`${r.date}-${i}`} className="my-2 border-t border-border pt-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <b>{GAMES.find((g) => g.slug === r.game)?.title ?? "미니 올림픽"}</b>
                    <span className="text-xs text-subtle">{new Date(r.date).toLocaleString("ko-KR")}</span>
                  </div>
                  <p className="my-1">{r.summary}</p>
                  <button type="button" className="inline-flex min-h-10 items-center text-xs font-bold underline underline-offset-4" onClick={() => copyText(r.summary)}>
                    결과 복사
                  </button>
                </div>
              ))
            )}
          </div>
        </details>
      </div>
    </section>
  );
}

const subscribeNoop = () => () => {};
const getFullscreenSupport = () => Boolean(document.fullscreenEnabled);
const getFullscreenSupportServer = () => false;

export function GameTools({ children }: { children: React.ReactNode }) {
  const game = usePathname().split("/").filter(Boolean).at(-1) ?? "";
  const favs = useStore(favorites);
  const { isAuthenticated, profile, supabaseEnabled } = useAuth();
  const [focus, setFocus] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canFullscreen = useSyncExternalStore(subscribeNoop, getFullscreenSupport, getFullscreenSupportServer);
  const marked = favs.includes(game);

  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
        setFocus(true);
      }
    } catch {
      toast.error("이 브라우저에서는 전체 화면을 지원하지 않아요.");
    }
  }

  const actions = (
    <>
      <button
        type="button"
        aria-pressed={focus}
        onClick={() => {
          cue("tap");
          setFocus(!focus);
          window.scrollTo(0, 0);
        }}
      >
        {focus ? "↙ 집중 종료" : "⛶ 집중 모드"}
      </button>
      {canFullscreen && (
        <button type="button" aria-pressed={isFullscreen} onClick={toggleFullscreen}>
          {isFullscreen ? "↙ 전체 화면 종료" : "🖥 전체 화면"}
        </button>
      )}
      {!focus && (
        <button
          type="button"
          aria-pressed={marked}
          onClick={() => {
            cue("tap");
            favorites.set(marked ? favs.filter((g) => g !== game) : [...favs, game]);
          }}
        >
          {marked ? "★ 즐겨찾기" : "☆ 즐겨찾기"}
        </button>
      )}
    </>
  );

  return (
    <div data-game={game} className={"game-shell game-page " + (focus ? "focus-play" : "")}>
      <div className="game-tools flex items-center gap-1.5">
        <div className="contents md:hidden">
          <ThemeMenu compact />
          <SoundButton compact />
          <button
            type="button"
            popoverTarget="extra-tools"
            aria-label="게임 메뉴"
            className="grid size-11 place-items-center rounded-lg border border-control bg-card"
          >
            <Ellipsis size={21} />
          </button>
        </div>
        <div className="play-actions hidden! md:flex!">
          {actions}
          <SoundButton />
        </div>
      </div>
      <div
        popover="auto"
        id="extra-tools"
        className="rounded-2xl border border-control bg-popover p-3 text-popover-foreground shadow-xl"
        onClick={(e) => {
          if ((e.target as Element).closest("button, a")) e.currentTarget.hidePopover();
        }}
      >
        <p className="mb-3 text-sm font-bold">{GAMES.find((g) => g.slug === game)?.summary}</p>
        <div className="play-actions">
          {actions}
          <Link href="/cards" prefetch={false} className="inline-flex items-center justify-center gap-1">
            🃏 덱 아레나
          </Link>
          <Link href="/rankings" prefetch={false} className="inline-flex items-center justify-center gap-1">
            <Trophy className="size-3.5" aria-hidden />
            공식 랭킹
          </Link>
          {supabaseEnabled &&
            (isAuthenticated ? (
              <button
                type="button"
                className="inline-flex items-center justify-center gap-1"
                onClick={async () => {
                  await signOutUser();
                  toast.info("로그아웃했어요.");
                }}
              >
                <LogOut className="size-3.5" aria-hidden />
                {profile?.displayName} 로그아웃
              </button>
            ) : (
              <button
                type="button"
                className="inline-flex items-center justify-center gap-1"
                onClick={() => openAuthDialog()}
              >
                <LogIn className="size-3.5" aria-hidden />
                사내 로그인
              </button>
            ))}
        </div>
      </div>
      {children}
    </div>
  );
}
