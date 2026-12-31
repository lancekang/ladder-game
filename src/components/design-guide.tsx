"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckIcon, Sparkles, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CopyResult, Hint, HudGrid, PhaseBadge, StageHeader, StatusLine } from "@/components/game-layout";
import { LiveBoard } from "@/components/live-board";
import { askConfirm } from "@/components/confirm-dialog";
import { THEMES, type ThemeId } from "@/lib/theme";
import { setTheme, useTheme } from "@/lib/theme-store";
import { cn } from "@/lib/utils";

type TokenDef = {
  name: string;
  role: string;
  note: string;
  fg?: string;
};

const BASE_GROUPS: { title: string; description: string; tokens: TokenDef[] }[] = [
  {
    title: "Neutrals · 유리 셸 & 표면",
    description: "바깥 배경, 카드, 게임 무대, 입력 필드, 우물 영역, 구분선과 텍스트 역할입니다.",
    tokens: [
      { name: "--background", role: "Background", note: "페이지 바탕", fg: "--foreground" },
      { name: "--stage", role: "Stage", note: "게임 카드·유리 표면", fg: "--foreground" },
      { name: "--card", role: "Card", note: "설정 패널·랭킹 카드", fg: "--card-foreground" },
      { name: "--field", role: "Field", note: "입력창·칩 기본 면", fg: "--foreground" },
      { name: "--well", role: "Well", note: "보드 안쪽 우물 영역", fg: "--foreground" },
      { name: "--border", role: "Border", note: "비활성/일반 구분선", fg: "--foreground" },
      { name: "--foreground", role: "Foreground", note: "기본 본문 텍스트", fg: "--background" },
      { name: "--muted-foreground", role: "Muted FG", note: "보조 안내·캡션", fg: "--card" },
    ],
  },
  {
    title: "Primary · Accent · Hot · Control",
    description: "선택 상태(Primary), 화면당 1개 주요 CTA(Accent), 진행 중 강조(Hot), 버튼 테두리(Control).",
    tokens: [
      { name: "--primary", role: "Primary", note: "선택·활성 탭·진행률", fg: "--primary-foreground" },
      { name: "--secondary", role: "Secondary", note: "배지·약한 강조 배경", fg: "--secondary-foreground" },
      { name: "--accent", role: "Accent (CTA)", note: "화면당 1개 주 실행 버튼", fg: "--accent-foreground" },
      { name: "--hot", role: "Hot", note: "정지·2차 굴리기 강조", fg: "--hot-foreground" },
      { name: "--control", role: "Control", note: "누를 수 있는 테두리(3:1+)", fg: "--card" },
      { name: "--ring", role: "Ring", note: ":focus-visible 포커스 링", fg: "--card" },
    ],
  },
  {
    title: "Status · 상태 의미 색",
    description: "성공/안전, 폭발/오류, 1위/당첨/주의 등 의미가 고정된 피드백 역할입니다.",
    tokens: [
      { name: "--success", role: "Success", note: "안전 칸·달성·솔리드 배지", fg: "--success-foreground" },
      { name: "--success-soft", role: "Success Soft", note: "안전 배경", fg: "--success" },
      { name: "--danger", role: "Danger", note: "폭발·오류·솔리드 배지", fg: "--danger-foreground" },
      { name: "--danger-soft", role: "Danger Soft", note: "오류·위험 배경", fg: "--danger" },
      { name: "--info", role: "Info", note: "정보·등급 솔리드 배지", fg: "--info-foreground" },
      { name: "--warn", role: "Warn", note: "주의·강조 솔리드 배지", fg: "--warn-foreground" },
      { name: "--warn-soft", role: "Warn Soft", note: "1위·당첨 카드 배경", fg: "--warn-ink" },
      { name: "--warn-ink", role: "Warn Ink", note: "1위·당첨 텍스트", fg: "--warn-soft" },
    ],
  },
];

const ARENA_TOKENS: TokenDef[] = [
  { name: "--arena", role: "Arena Base", note: "무대 본체 바닥 색", fg: "--arena-ink" },
  { name: "--arena-top", role: "Arena Top", note: "상단 그라데이션·보조 버튼", fg: "--arena-ink" },
  { name: "--arena-well", role: "Arena Well", note: "이중 베벨·결과 박스 베이스", fg: "--arena-ink" },
  { name: "--arena-line", role: "Arena Line", note: "무대 외곽선", fg: "--arena-ink" },
  { name: "--arena-glow", role: "Arena Glow", note: "중앙 방사형 조명", fg: "--arena-ink" },
  { name: "--arena-ink", role: "Arena Ink", note: "무대 기본 텍스트", fg: "--arena" },
  { name: "--arena-muted", role: "Arena Muted", note: "무대 보조 라벨", fg: "--arena" },
  { name: "--arena-gold", role: "Arena Gold", note: "점수·확률·당첨 강조", fg: "--arena-gold-ink" },
  { name: "--arena-gold-ink", role: "Gold Ink", note: "골드 버튼 위 텍스트", fg: "--arena-gold" },
];

const SECTIONS = [
  { id: "tokens", label: "색상 토큰" },
  { id: "arena", label: "아케이드 무대" },
  { id: "typography", label: "타이포그래피" },
  { id: "surfaces", label: "반경 · 표면" },
  { id: "components", label: "컴포넌트" },
  { id: "layout", label: "레이아웃 · 바" },
  { id: "rules", label: "Do / Don't" },
];

const CONVENTIONS = [
  {
    topic: "색상 선언",
    doText: "var(--arena*), var(--primary), var(--warn-soft) 같은 역할 토큰만 사용",
    dontText: "CSS 모듈·TSX에 #201b42, bg-amber-200, text-indigo-200 하드코딩",
  },
  {
    topic: "결과 복사 버튼",
    doText: '어두운 무대 안에서는 <CopyResult tone="arena" /> 명시',
    dontText: "비레이어 CSS(.panel button { color: white })로 유틸리티 덮어쓰기",
  },
  {
    topic: "포커스 링",
    doText: "ring-2 ring-(--player) ring-offset-2 ring-offset-well로 배경에 맞춤",
    dontText: "색상 없는 ring-offset-2 (다크 테마에서 흰 테두리 갭 노출)",
  },
  {
    topic: "배경 SVG 비율",
    doText: 'preserveAspectRatio="xMidYMid slice" + background-size: cover',
    dontText: 'preserveAspectRatio="none" + 100% 100% (원형 반딧불 찌그러짐)',
  },
  {
    topic: "체크박스",
    doText: "@/components/ui/checkbox 공통 컴포넌트 사용",
    dontText: '기본 네이티브 <input type="checkbox"> 노출',
  },
  {
    topic: "확인 대화상자",
    doText: "askConfirm() / <ConfirmDialog> 네이티브 모달(위험 확인은 취소 autoFocus)",
    dontText: "window.confirm() 호출, role=\"dialog\"·aria-modal 중복 지정",
  },
  {
    topic: "상태 배지 대비",
    doText: "bg-danger text-danger-foreground, bg-warn text-warn-foreground 등 대응 토큰 조합",
    dontText: "bg-danger text-white, bg-warn text-warn-ink (다크 테마 대비 붕괴)",
  },
  {
    topic: "가로 필터·탭",
    doText: "<ScrollStrip>으로 양끝 페이드 + 40px 좌/우 스크롤 버튼 제공",
    dontText: "스크롤바만 숨겨 마우스 사용자가 오른쪽 칩을 탐색 못 하게 방치",
  },
  {
    topic: "모달 <dialog>",
    doText: 'showModal() + closedby="any" + backdrop rect 폴백 + 포커스 복귀',
    dontText: "바깥 클릭 닫기 누락 또는 닫힌 뒤 포커스 소실",
  },
  {
    topic: "라이브 리전",
    doText: '갱신되는 문구 요소 1곳에만 role="status" aria-live="polite"',
    dontText: "확률 바·목록(<ol>) 전체를 aria-live 컨테이너로 감싸기",
  },
  {
    topic: "반경(Radius)",
    doText: "6px(--radius-sm) · 8px(--radius) · 12px(--panel-radius) 3단계 유지",
    dontText: "게임마다 임의의 10px · 14px · 18px 반경 혼용",
  },
  {
    topic: "접근성 타이포그래피",
    doText: "rem 기반 본문 14px+(text-sm), 배지 최소 12px(text-xs) + text-scale 메타",
    dontText: "9px~11px 고정 px 텍스트나 텍스트 박스에 고정 height 지정",
  },
  {
    topic: "보조 접근성",
    doText: "장식 이모지 aria-hidden + 순위/상태는 .sr-only 병기, SVG id는 useId()",
    dontText: "역할 없는 <span>에 aria-label 작성, 고정 SVG id 하드코딩",
  },
  {
    topic: "CSS 모듈 변수",
    doText: ":root 실정의 변수(var(--muted), var(--secondary-foreground)) 또는 --color-* 사용",
    dontText: "Tailwind 전용 별칭(var(--primary-soft), var(--primary-ink))을 직접 참조",
  },
  {
    topic: "정적 링크",
    doText: "Next 16 정적 export 내부 <Link>에는 prefetch={false} 지정",
    dontText: "기본 프리페치 방치(__next.*.__PAGE__.txt 404 유발)",
  },
  {
    topic: "성능 · 모션",
    doText: "흐림은 76px 고정 바/모달 백드롭에만 사용, reduced-motion 분기 필수",
    dontText: "큰 게임 카드 전체에 backdrop-filter 남발",
  },
];

const DEMO_MARKS = [
  { name: "참가자 1", value: 940, detail: "오차 +60ms" },
  { name: "참가자 2", value: 820, detail: "오차 -180ms" },
];

export function DesignGuide() {
  const theme = useTheme();
  const [sampleChecked, setSampleChecked] = useState(true);
  const [confirmResult, setConfirmResult] = useState<string>("아직 실행 전");
  const [resolved, setResolved] = useState<Record<string, string>>({});

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const style = getComputedStyle(document.documentElement);
      const next: Record<string, string> = {};
      for (const g of BASE_GROUPS) {
        for (const t of g.tokens) next[t.name] = style.getPropertyValue(t.name).trim();
      }
      for (const t of ARENA_TOKENS) next[t.name] = style.getPropertyValue(t.name).trim();
      setResolved(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [theme]);

  const currentTheme = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  return (
    <div className="space-y-8 pb-6">
      {/* Header & Live Theme Switcher */}
      <section className="ink-box rounded-2xl bg-stage p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <Link
              href="/"
              prefetch={false}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-control bg-field px-3 text-xs font-bold hover:bg-muted"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              홈으로
            </Link>
            <h1 className="pt-1 text-2xl font-black tracking-tight md:text-3xl">디자인 시스템 & 컨벤션</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-subtle">
              <strong className="text-foreground">Glass Chrome + Deep Arcade Arena</strong> 원칙을 6개 테마에 실시간으로
              적용해 검증하는 라이브 가이드입니다. 아래 테마를 눌러 모든 토큰·무대·컴포넌트 변화를 바로 확인하세요.
            </p>
          </div>
          <Badge variant="secondary" className="px-3 py-1 text-xs font-bold">
            현재 테마 · {currentTheme.label}
          </Badge>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="미리보기 테마 전환">
          {THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(t.id as ThemeId)}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-bold transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-control bg-field text-foreground hover:bg-muted",
                )}
              >
                <span className="flex overflow-hidden rounded-full border border-ink/40" aria-hidden>
                  {t.swatch.map((c) => (
                    <span key={c} className="size-3" style={{ background: c }} />
                  ))}
                </span>
                {t.label}
              </button>
            );
          })}
        </div>

        <nav aria-label="섹션 바로가기" className="mt-4 flex flex-wrap gap-1.5 border-t border-border pt-3">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="inline-flex min-h-10 items-center rounded-sm bg-secondary px-2.5 text-xs font-bold text-secondary-foreground hover:brightness-95"
            >
              {s.label}
            </a>
          ))}
        </nav>
      </section>

      {/* 1. Base Color Role Tokens */}
      <section id="tokens" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">01 / COLOR ROLES</p>
          <h2 className="text-xl font-black">기본 색상 역할 토큰</h2>
        </div>
        {BASE_GROUPS.map((group) => (
          <div key={group.title} className="ink-box rounded-2xl bg-card p-4 md:p-5">
            <h3 className="text-base font-black">{group.title}</h3>
            <p className="mt-0.5 text-xs text-subtle">{group.description}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {group.tokens.map((t) => (
                <div key={t.name} className="overflow-hidden rounded-lg border border-border bg-field">
                  <div
                    className="flex h-14 items-end p-2.5 text-xs font-extrabold"
                    style={{
                      backgroundColor: `var(${t.name})`,
                      color: t.fg ? `var(${t.fg})` : "var(--foreground)",
                    }}
                  >
                    <span>Aa 123</span>
                  </div>
                  <div className="space-y-0.5 border-t border-border p-2.5">
                    <div className="font-mono text-xs font-bold break-all">{t.name}</div>
                    <div className="font-mono text-[11px] font-semibold text-foreground">{resolved[t.name] || "…"}</div>
                    <div className="text-[11px] text-subtle">{t.role} · {t.note}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* 2. Deep Arcade Arena Tokens */}
      <section id="arena" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">02 / ARCADE ARENA</p>
          <h2 className="text-xl font-black">아케이드 무대 토큰 (--arena-*)</h2>
          <p className="mt-1 text-sm text-subtle">
            라이트 테마에서도 각 테마의 hue에 맞춘 깊은 톤을 유지해 주사위·폭탄·표적·타이밍·시상식의 몰입도와 대비를
            확보합니다.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="ink-box rounded-2xl bg-card p-4 md:p-5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {ARENA_TOKENS.map((t) => (
                <div key={t.name} className="overflow-hidden rounded-lg border border-border bg-field">
                  <div
                    className="flex h-12 items-end p-2 text-xs font-extrabold"
                    style={{
                      backgroundColor: `var(${t.name})`,
                      color: t.fg ? `var(${t.fg})` : "var(--arena-ink)",
                    }}
                  >
                    <span>Aa</span>
                  </div>
                  <div className="space-y-0.5 border-t border-border p-2">
                    <div className="font-mono text-[11px] font-bold break-all">{t.name}</div>
                    <div className="font-mono text-[11px] font-semibold text-foreground">{resolved[t.name] || "…"}</div>
                    <div className="text-[11px] text-subtle">{t.note}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="flex flex-col justify-between rounded-2xl border-2 border-(--arena-line) p-5 text-(--arena-ink)"
            style={{
              background:
                "radial-gradient(ellipse at 50% 25%, color-mix(in srgb, var(--arena-glow) 45%, transparent), transparent 72%), linear-gradient(155deg, var(--arena-top), var(--arena))",
              boxShadow:
                "inset 0 0 0 4px var(--arena-well), inset 0 0 0 5px color-mix(in srgb, var(--arena-muted) 22%, transparent), inset 0 6px 24px #0008",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-(--arena-muted)">아케이드 무대 미리보기</div>
                <div className="text-lg font-black">오늘의 최고 기록</div>
              </div>
              <Sparkles className="size-5 text-(--arena-gold)" aria-hidden />
            </div>
            <div className="my-5 rounded-2xl border border-(--arena-gold)/25 bg-(--arena-well)/65 px-4 py-4 text-center tabular-nums">
              <div className="text-xs font-bold text-(--arena-muted)">{currentTheme.label} · ARENA SPECIMEN</div>
              <div className="mt-1 text-4xl font-black text-(--arena-gold)">1,000점</div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <CopyResult text="디자인 시스템 아케이드 무대 샘플 · 1,000점" tone="arena" />
              <button
                type="button"
                className="min-h-10 rounded-lg px-4 text-xs font-extrabold text-(--arena-gold-ink)"
                style={{
                  background: "linear-gradient(color-mix(in srgb, var(--arena-gold) 72%, #fff), var(--arena-gold))",
                }}
              >
                강조 액션
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Typography */}
      <section id="typography" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">03 / TYPOGRAPHY</p>
          <h2 className="text-xl font-black">타이포그래피 & 수치 표기</h2>
        </div>
        <div className="ink-box divide-y divide-border rounded-2xl bg-card px-4 md:px-5">
          {[
            { label: "StepLabel · 11px / 800", cls: "text-[11px] font-extrabold tracking-[1px] text-subtle", sample: "01 / 파티 설정" },
            { label: "Caption Floor · 12px (0.75rem)", cls: "text-xs font-bold text-subtle", sample: "배지·캡션 최소 가독성 하한선 (12px 미만 금지)" },
            { label: "H1 · 24px~30px / 900", cls: "text-2xl font-black tracking-tight md:text-3xl", sample: "오늘은 뭐 할까요?" },
            { label: "H2 · 16px~18px / 700", cls: "text-base font-bold md:text-lg", sample: "폭탄을 피해 눌러보세요!" },
            { label: "Body · 13px~14px / keep-all", cls: "text-sm leading-relaxed text-subtle", sample: "한 기기에서 돌아가며 즐기는 파티·스코어 미니게임입니다. 한글 단어 중간이 어색하게 끊기지 않도록 keep-all을 유지합니다." },
            { label: "Score · tabular-nums", cls: "text-3xl font-black tabular-nums", sample: "00:05.00 · 1,250점 · 12.5%" },
          ].map((row) => (
            <div key={row.label} className="grid gap-1.5 py-4 sm:grid-cols-[210px_minmax(0,1fr)] sm:items-baseline sm:gap-4">
              <span className="font-mono text-[11px] font-bold text-subtle">{row.label}</span>
              <div className={row.cls}>{row.sample}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Radii & Surfaces */}
      <section id="surfaces" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">04 / RADIUS & SURFACES</p>
          <h2 className="text-xl font-black">반경 3단계 & 표면 계층</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "6px · --radius-sm", desc: "PhaseBadge, 소형 태그", radius: "var(--radius-sm)" },
            { label: "8px · --radius", desc: "버튼, 입력창, 타일, 리스트 행", radius: "var(--radius)" },
            { label: "12px · --panel-radius", desc: "Panel, Stage, Arena, Modal", radius: "var(--panel-radius)" },
          ].map((item) => (
            <div key={item.label} className="ink-box rounded-2xl bg-card p-4">
              <div
                className="flex h-20 items-center justify-center border-2 border-primary bg-primary-soft text-sm font-black text-foreground"
                style={{ borderRadius: item.radius }}
              >
                {item.label}
              </div>
              <p className="mt-2.5 text-xs text-subtle">{item.desc}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="ink-box rounded-2xl bg-stage p-4">
            <div className="font-mono text-xs font-bold">.ink-box</div>
            <p className="mt-1 text-xs text-subtle">반투명 유리 카드 + 상단 하이라이트 + 하단 그림자</p>
          </div>
          <div className="dot-grid rounded-2xl border border-border bg-well p-4">
            <div className="font-mono text-xs font-bold">.dot-grid + bg-well</div>
            <p className="mt-1 text-xs text-subtle">사다리 등 밝은 보드 내부 우물 표면</p>
          </div>
          <div className="timer-screen flex flex-col items-center justify-center p-4 text-center">
            <div className="font-mono text-[11px] font-bold text-(--arena-muted)">.timer-screen</div>
            <div className="text-2xl font-black tabular-nums text-(--arena-gold)">05.00초</div>
          </div>
        </div>
      </section>

      {/* 5. Shared Components */}
      <section id="components" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">05 / COMPONENTS</p>
          <h2 className="text-xl font-black">공통 컴포넌트 샘플</h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="ink-box space-y-4 rounded-2xl bg-card p-4 md:p-5">
            <StageHeader step="BUTTONS & CONTROLS" title="버튼 변형 & 입력 요소" aside={<PhaseBadge>PLAYING</PhaseBadge>} />
            <div className="flex flex-wrap gap-2">
              <Button variant="cta" className="min-h-10 px-4">주요 CTA</Button>
              <Button variant="default" className="min-h-10 px-3">Default</Button>
              <Button variant="soft" className="min-h-10 px-3">Soft</Button>
              <Button variant="chip" aria-pressed="true" className="min-h-10 px-3">Chip 선택</Button>
              <Button variant="chip" aria-pressed="false" className="min-h-10 px-3">Chip 기본</Button>
              <Button variant="outline" className="min-h-10 px-3">Outline</Button>
              <Button variant="secondary" className="min-h-10 px-3">Secondary</Button>
              <Button variant="danger" className="min-h-10 px-3">Danger</Button>
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
                <Checkbox checked={sampleChecked} onCheckedChange={(v) => setSampleChecked(v === true)} />
                공통 Checkbox ({sampleChecked ? "켜짐" : "꺼짐"})
              </label>
              <Badge>신규</Badge>
              <Badge variant="secondary">랭킹</Badge>
              <CopyResult text="밝은 표면 결과 복사 샘플" />
            </div>
            <HudGrid
              items={[
                { label: "이번 점수", value: "850" },
                { label: "콤보 (배율)", value: "4 (1.5x)" },
                { label: "남은 시간", value: "12.4s" },
              ]}
            />
            <StatusLine text="일반 상태 안내 문구입니다. (role=status)" className="mt-2" />
            <StatusLine text="오류/경고 상태 안내 문구입니다." error className="mt-2" />
            <Hint className="my-0">Hint 컴포넌트는 보조 규칙이나 조작 팁을 12px로 조용히 안내합니다.</Hint>
            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold">확인 모달 (askConfirm / ConfirmDialog)</span>
                <span className="rounded-sm bg-secondary px-2 py-0.5 text-[11px] font-bold text-secondary-foreground">
                  결과: {confirmResult}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  className="min-h-10 px-3"
                  onClick={async () => {
                    const ok = await askConfirm({
                      title: "이번 도전을 끝낼까요?",
                      description: "현재 진행 중인 기록은 저장되지 않고 처음으로 돌아갑니다.",
                      confirmLabel: "끝내기",
                      cancelLabel: "계속하기",
                      tone: "danger",
                    });
                    setConfirmResult(ok ? "위험 확인: 끝내기" : "위험 확인: 취소");
                  }}
                >
                  위험 확인 모달
                </Button>
                <Button
                  variant="outline"
                  className="min-h-10 px-3"
                  onClick={async () => {
                    const ok = await askConfirm({
                      title: "설정을 기본값으로 되돌릴까요?",
                      description: "참가자 명단과 저장된 기록은 그대로 유지됩니다.",
                      confirmLabel: "되돌리기",
                      cancelLabel: "취소",
                      tone: "default",
                    });
                    setConfirmResult(ok ? "일반 확인: 되돌리기" : "일반 확인: 취소");
                  }}
                >
                  일반 확인 모달
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <LiveBoard
              players={["참가자 1", "참가자 2", "참가자 3"]}
              marks={DEMO_MARKS}
              active="참가자 3"
              latest="참가자 2"
              unit="점"
            />
            <div className="ink-box rounded-2xl bg-card p-4">
              <h3 className="text-sm font-black">링 오프셋 규칙 샘플 (well 표면 위)</h3>
              <div className="mt-3 flex flex-wrap gap-3 rounded-xl bg-well p-3">
                <span className="rounded-lg border-2 border-primary bg-field px-3 py-2 text-xs font-bold ring-2 ring-primary ring-offset-2 ring-offset-well">
                  ✓ ring-offset-well
                </span>
                <span className="rounded-lg bg-warn-soft px-3 py-2 text-xs font-bold text-warn-ink ring-1 ring-warn-line">
                  🏆 당첨 / 1위 배지
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Layout & ActionBar Anatomy */}
      <section id="layout" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">06 / LAYOUT & ACTION BAR</p>
          <h2 className="text-xl font-black">그리드 & 고정 하단 바 구조</h2>
        </div>
        <div className="ink-box space-y-4 rounded-2xl bg-card p-4 md:p-5">
          <div className="grid gap-3 md:grid-cols-[200px_minmax(0,1fr)_220px]">
            <div className="rounded-xl border border-dashed border-control bg-well p-3 text-center">
              <div className="font-mono text-xs font-bold">280px · Panel</div>
              <div className="mt-1 text-[11px] text-subtle">모바일에서는 접이식 요약 바</div>
            </div>
            <div className="rounded-xl border border-dashed border-primary bg-primary-soft p-3 text-center">
              <div className="font-mono text-xs font-bold">minmax(0, 1fr) · Stage</div>
              <div className="mt-1 text-[11px] text-subtle">남는 폭·높이 흡수 (flex-1)</div>
            </div>
            <div className="rounded-xl border border-dashed border-control bg-well p-3 text-center">
              <div className="font-mono text-xs font-bold">300px · Ranking</div>
              <div className="mt-1 text-[11px] text-subtle">1180px 미만에서는 하단 전폭</div>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <div className="text-xs font-bold text-subtle">ActionBar 인라인 미리보기 (실제 화면에서는 하단 76px 고정 · 항상 같은 슬롯 수 유지)</div>
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-stage p-3 sm:flex-row">
              <div className="grid h-12 flex-1 place-items-center rounded-lg border border-control bg-secondary px-2 text-xs font-bold text-secondary-foreground">
                left · ↺ 처음부터
              </div>
              <div className="grid h-12 flex-1 place-items-center rounded-lg border border-ink bg-accent px-2 text-xs font-black text-accent-foreground">
                main · accent (시작)
              </div>
              <div className="grid h-12 flex-1 place-items-center rounded-lg border border-control bg-hot px-2 text-xs font-black text-hot-foreground">
                main · hot (정지/2차)
              </div>
              <div className="grid h-12 flex-1 place-items-center rounded-lg border border-dashed border-control bg-muted px-2 text-xs font-bold text-foreground">
                hint · 안내 슬롯
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Do / Don't */}
      <section id="rules" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[1px] text-subtle">07 / CONVENTIONS</p>
          <h2 className="text-xl font-black">필수 컨벤션 (Do / Don&apos;t)</h2>
        </div>
        <div className="ink-box overflow-x-auto rounded-2xl bg-card">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-well text-subtle">
                <th className="px-4 py-3 font-extrabold">항목</th>
                <th className="px-4 py-3 font-extrabold text-success">권장 (Do)</th>
                <th className="px-4 py-3 font-extrabold text-danger">지양 (Don&apos;t)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {CONVENTIONS.map((row) => (
                <tr key={row.topic} className="align-top">
                  <td className="px-4 py-3 font-bold whitespace-nowrap">{row.topic}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-start gap-1.5">
                      <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                      <span>{row.doText}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-subtle">
                    <span className="inline-flex items-start gap-1.5">
                      <XIcon className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />
                      <span>{row.dontText}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
