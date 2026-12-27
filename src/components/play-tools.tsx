"use client";

import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useStore } from "@/lib/local-store";
import { useRoster, useMasterRoster, addRosterMember, deleteMember, setPresent } from "@/lib/roster";
import { copyText, cue, favorites, historyStore, sound } from "@/lib/play";
import { GAMES } from "@/lib/content";
import { toast } from "sonner";

export function SoundButton() {
  const enabled = useStore(sound);
  return (
    <button
      type="button"
      aria-pressed={enabled}
      onClick={() => {
        const next = !enabled;
        sound.set(next);
        if (next) cue("tap");
      }}
    >
      {enabled ? "🔊 효과음 켜짐" : "🔇 효과음 꺼짐"}
    </button>
  );
}

export function Attendance() {
  const all = useMasterRoster();
  const players = useRoster();
  const [editing, setEditing] = useState(false);
  return (
    <details className="play-details">
      <summary>
        👥 오늘의 참가자 {players.length}/{all.length}명
      </summary>
      <p>이름을 누르면 오늘만 제외해요. 공통 명단은 그대로 유지됩니다. (최소 2명)</p>
      <div className="play-actions">
        {all.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={players.includes(n)}
            disabled={players.includes(n) && players.length <= 2}
            onClick={() =>
              setPresent(players.includes(n) ? players.filter((x) => x !== n) : all.filter((x) => players.includes(x) || x === n))
            }
          >
            {players.includes(n) ? "✓ " : ""}
            {n}
          </button>
        ))}
        <button type="button" onClick={() => setPresent(all)}>
          전원 참여
        </button>
      </div>
      <form
        className="play-actions"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const r = addRosterMember(String(new FormData(form).get("name") || ""));
          if (r.ok) form.reset();
          else toast.error(r.msg);
        }}
      >
        <input
          className="min-w-0 flex-1 rounded-xl bg-field px-3"
          required
          name="name"
          maxLength={20}
          placeholder="공통 명단에 이름 추가"
          aria-label="새 참가자"
        />
        <button type="submit">추가</button>
      </form>
      <div className="play-actions">
        <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          공통 명단 편집
        </button>
        {editing &&
          all.map((n) => (
            <button
              type="button"
              disabled={all.length <= 2}
              key={n}
              onClick={() => {
                if (confirm(n + " 님을 전체 명단에서 삭제할까요?")) deleteMember(n);
              }}
            >
              {n} 삭제
            </button>
          ))}
      </div>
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
    <section className="ink-box mb-6 rounded-3xl p-4">
      <div className="play-actions">
        <Link className="cup-link" href="/cup">
          🏆 미니 올림픽
        </Link>
        <SoundButton />
        {GAMES.filter((g) => favs.includes(g.slug)).map((g) => (
          <Link key={g.slug} href={g.href}>
            ★ {g.title}
          </Link>
        ))}
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        <Attendance />
        <details className="play-details">
          <summary>
            🕘 오늘 {todayCount}건 · 최근 {recent.length}건
          </summary>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-subtle">
            <span>이 브라우저에 최근 60건까지 보관해요.</span>
            <button
              type="button"
              className="rounded-lg border border-border bg-field px-2.5 py-1 font-bold text-foreground"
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
                  <button type="button" className="text-xs font-bold underline" onClick={() => copyText(r.summary)}>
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

export function GameTools({ game, children }: { game: string; children: React.ReactNode }) {
  const favs = useStore(favorites);
  const recent = useStore(historyStore);
  const [initial, setInitial] = useState(() => recent[0]);
  const [focus, setFocus] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canFullscreen = useSyncExternalStore(subscribeNoop, getFullscreenSupport, getFullscreenSupportServer);
  const [roundKey, setRoundKey] = useState(0);
  const marked = favs.includes(game);
  const last = recent[0];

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
        setFocus(true);
        await document.documentElement.requestFullscreen();
      }
    } catch {
      toast.error("이 브라우저에서는 전체 화면을 지원하지 않아요.");
    }
  }

  function replayGame() {
    cue("tap");
    setInitial(historyStore.get()[0]);
    setRoundKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div data-game={game} className={"game-shell " + (focus ? "focus-play" : "")}>
      <div className="play-actions mb-3">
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
        <SoundButton />
      </div>
      <Fragment key={roundKey}>{children}</Fragment>
      {last && last !== initial && last.game === game && (
        <section className="ink-box mt-4 rounded-2xl p-4" aria-live="polite">
          <b>🏆 이번 경기 결과</b>
          <p className="my-2 text-sm">{last.summary}</p>
          <div className="play-actions">
            <button type="button" onClick={() => copyText(last.summary)}>
              결과 복사
            </button>
            <button type="button" onClick={replayGame}>
              한 판 더
            </button>
            <Link href="/">다른 게임</Link>
          </div>
        </section>
      )}
    </div>
  );
}
