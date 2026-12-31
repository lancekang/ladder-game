"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Crown, LogIn, Swords, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openAuthDialog, useAuth } from "@/lib/auth";
import { buildOfficialGameRows, loadRankingSnapshot, useRankingSnapshot } from "@/lib/personal-ranking";
import { cn } from "@/lib/utils";

const MEDALS = ["🥇", "🥈", "🥉"];

/**
 * Compact home-page live ranking widget placed above the Score Games section.
 */
export default function HomeRankingWidget() {
  const auth = useAuth();
  const snap = useRankingSnapshot("month");

  useEffect(() => {
    if (auth.isAuthenticated) {
      void loadRankingSnapshot("month");
    }
  }, [auth.isAuthenticated]);

  if (!auth.supabaseEnabled) return null;

  if (auth.status === "loading") {
    return (
      <section
        aria-busy="true"
        aria-label="공식 랭킹 불러오는 중"
        className="ink-box mb-6 h-[176px] animate-pulse rounded-2xl bg-card"
      />
    );
  }

  if (!auth.isAuthenticated) {
    return (
      <section
        aria-label="공식 랭킹 로그인 안내"
        className="ink-box mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4"
      >
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-1.5 text-sm font-black md:text-base">
            <Trophy className="size-4 text-primary" aria-hidden />
            이달의 사내 공식 랭킹 & 스쿼드 대항전
          </h2>
          <p className="text-xs leading-relaxed text-subtle">
            <strong>@dfluid.kr</strong> 사내 메일로 로그인하면 표적 터치 · 정밀 타이밍 · 주사위 개인 순위와 스쿼드 대항전 점수가 서버에 기록돼요.
          </p>
        </div>
        <Button
          type="button"
          variant="default"
          className="min-h-10 shrink-0 px-4 text-xs font-bold"
          onClick={() => openAuthDialog("사내 메일로 로그인하고 이달의 공식 랭킹과 스쿼드 대항전을 확인해 보세요.")}
        >
          <LogIn className="size-3.5" aria-hidden />
          사내 메일 로그인
        </Button>
      </section>
    );
  }

  const players = snap.data.players;
  const squads = snap.data.squads;
  const me = players.find((p) => p.userId === auth.profile?.userId);

  const targetChamp = buildOfficialGameRows(players, "target", "best")[0];
  const timingChamp = buildOfficialGameRows(players, "timing", "best")[0];
  const diceChamp = buildOfficialGameRows(players, "dice", "best")[0];

  return (
    <section aria-label="이달의 공식 랭킹 요약" className="ink-box mb-6 rounded-2xl bg-card p-4 md:p-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-1.5 text-base font-black md:text-lg">
            <Trophy className="size-5 text-primary" aria-hidden />
            이달의 공식 랭킹
          </h2>
          {me && (
            <span className="rounded-sm border border-primary-line bg-secondary px-2 py-0.5 text-xs font-extrabold text-secondary-foreground tabular-nums">
              내 종합 {me.overallRank}위 · {me.totalGp} GP
            </span>
          )}
        </div>
        <Link
          href="/rankings/"
          prefetch={false}
          className="inline-flex min-h-10 items-center gap-1 rounded-lg border-[1.5px] border-ink bg-field px-3 py-1 text-xs font-bold text-foreground hover:bg-primary-soft"
        >
          전체 랭킹 패널 →
        </Link>
      </div>

      {snap.status === "error" ? (
        <p className="rounded-lg bg-danger-soft px-3 py-2.5 text-xs font-bold text-danger">{snap.error}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {/* 1. Overall Top 3 */}
          <div className="rounded-2xl border border-border bg-well p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-subtle">
              <span className="flex items-center gap-1 text-foreground">
                <Crown className="size-3.5 text-primary" aria-hidden />
                개인 종합 TOP 3
              </span>
              <span>만점 250 GP</span>
            </div>
            {players.length === 0 ? (
              <p className="py-4 text-center text-xs text-subtle">이번 달 첫 기록을 남겨 보세요!</p>
            ) : (
              <ol className="space-y-1.5 tabular-nums">
                {players.slice(0, 3).map((p) => (
                  <li
                    key={p.userId}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs",
                      p.overallRank === 1 ? "border-warn-line bg-warn-soft font-extrabold" : "border-border bg-field",
                    )}
                  >
                    <span className="min-w-0 truncate">
                      {p.overallRank <= 3 ? MEDALS[p.overallRank - 1] : `${p.overallRank}위`}{" "}
                      <strong className="font-extrabold">{p.playerName}</strong>
                      {p.squadName && (
                        <span className="ml-1 text-[11px] text-subtle">
                          ({p.squadName.replace(/\s*스쿼드$/, "")})
                        </span>
                      )}
                    </span>
                    <strong className="shrink-0 font-black">{p.totalGp} GP</strong>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* 2. Squad Battle */}
          <div className="rounded-2xl border border-border bg-well p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-subtle">
              <span className="flex items-center gap-1 text-foreground">
                <Swords className="size-3.5 text-primary" aria-hidden />
                스쿼드 대항전
              </span>
              <span>에이스 + 단합</span>
            </div>
            {squads.length === 0 ? (
              <p className="py-4 text-center text-xs text-subtle">등록된 스쿼드가 없어요.</p>
            ) : (
              <ol className="space-y-1.5 tabular-nums">
                {squads.slice(0, 3).map((sq) => (
                  <li
                    key={sq.squadId}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs",
                      sq.squadRank === 1 && sq.squadScore > 0
                        ? "border-warn-line bg-warn-soft font-extrabold"
                        : "border-border bg-field",
                    )}
                  >
                    <span className="min-w-0 truncate">
                      {sq.squadRank <= 3 ? MEDALS[sq.squadRank - 1] : `${sq.squadRank}위`}{" "}
                      <strong className="font-extrabold">{sq.squadName}</strong>
                      <span className="ml-1 text-[11px] text-subtle">
                        ({sq.activeMembers}/{sq.memberCount}명)
                      </span>
                    </span>
                    <strong className="shrink-0 font-black">{sq.squadScore.toFixed(1)}점</strong>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* 3. Discipline Champions */}
          <div className="rounded-2xl border border-border bg-well p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-subtle">
              <span className="text-foreground">👑 종목별 1위</span>
              <span>최고 기록 기준</span>
            </div>
            <ul className="space-y-1.5 text-xs tabular-nums">
              {[
                { href: "/games/target/", label: "🎯 표적", row: targetChamp },
                { href: "/games/timing/", label: "⏱️ 타이밍", row: timingChamp },
                { href: "/games/dice/", label: "🎲 주사위", row: diceChamp },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-field px-2.5 py-1.5 hover:bg-muted"
                  >
                    <span className="font-extrabold text-foreground">{item.label}</span>
                    {item.row ? (
                      <span className="truncate font-bold text-foreground">
                        {item.row.playerName} · <strong>{item.row.primary.toLocaleString()}점</strong>
                      </span>
                    ) : (
                      <span className="text-subtle">도전 대기 →</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
