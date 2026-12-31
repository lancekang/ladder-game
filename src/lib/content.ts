/**
 * Content registry. The home hub and the header navigation are generated from
 * this list, so new content (games, tools, pages) only needs an entry here plus
 * its route under src/app.
 */
export type ContentCategory = "party" | "score" | "tool";

export interface ContentItem {
  slug: string;
  href: string;
  emoji: string;
  title: string;
  summary: string;
  category: ContentCategory;
  /** Records scores into the ranking store. */
  ranked?: boolean;
  /** Visible in navigation only to Squad Leaders and Master. */
  leaderOnly?: boolean;
}

export const CATEGORY_LABELS: Record<ContentCategory, { title: string; description: string }> = {
  party: { title: "파티 게임", description: "한 기기로 함께 즐기는 즉석 복불복 한 판" },
  score: { title: "스코어 게임", description: "점수를 쌓아 공식 랭킹과 카드 팩을 얻는 게임" },
  tool: { title: "사내 아레나 · 도구", description: "올스타 덱 빌딩 배틀, 공식 랭킹, 스쿼드 관리" },
};

export const CONTENT: readonly ContentItem[] = [
  {
    slug: "ladder",
    href: "/games/ladder",
    emoji: "🪜",
    title: "사다리게임",
    summary: "꽝·당첨, 커피·간식 쏘기, 발표 순서, 직접 입력으로 사다리를 타요.",
    category: "party",
  },
  {
    slug: "race",
    href: "/games/race",
    emoji: "🏁",
    title: "동물 경주",
    summary: "동물을 고르면 단·중·장거리 중 하나를 추첨해 타원 트랙을 달려요.",
    category: "party",
  },
  {
    slug: "bomb",
    href: "/games/bomb",
    emoji: "💣",
    title: "복불복 폭탄",
    summary: "돌아가며 칸을 눌러 숨은 폭탄을 피하는 즉석 게임.",
    category: "party",
  },
  {
    slug: "croc",
    href: "/games/croc",
    emoji: "🐊",
    title: "악어의 한입",
    summary: "길게 눌러 점수를 모으고, 악어가 입을 닫기 전에 손을 떼세요!",
    category: "party",
  },
  {
    slug: "reaction",
    href: "/games/reaction",
    emoji: "🚦",
    title: "반응속도 대결",
    summary: "초록불이 켜지면 탭! 한 명씩 도전하고 반응 시간을 비교해요.",
    category: "party",
  },
  {
    slug: "target",
    href: "/games/target",
    emoji: "🎯",
    title: "표적 터치",
    summary: "25초 동안 별과 황금별을 터치해 콤보 점수를 쌓아요.",
    category: "score",
    ranked: true,
  },
  {
    slug: "timing",
    href: "/games/timing",
    emoji: "⏱️",
    title: "정밀 타이밍",
    summary: "숫자가 가려진 채로 목표 시간에 딱 맞춰 멈춰요.",
    category: "score",
    ranked: true,
  },
  {
    slug: "dice",
    href: "/games/dice",
    emoji: "🎲",
    title: "주사위 2번",
    summary: "두 번 굴린 합계(2~12)로 순위를 겨뤄요.",
    category: "score",
    ranked: true,
  },
  {
    slug: "cards",
    href: "/cards",
    emoji: "🃏",
    title: "올스타 덱 아레나",
    summary: "출석과 미니게임으로 카드를 모아 5인 대표 덱을 짜고, 사내 동료와 비동기 대결해요.",
    category: "tool",
  },
  {
    slug: "rankings",
    href: "/rankings",
    emoji: "🏆",
    title: "공식 랭킹 시스템",
    summary: "전사 GP 종합 순위, 종목별 최고 기록, 스쿼드 대항전과 내 전적을 확인해요.",
    category: "tool",
  },
  {
    slug: "squads",
    href: "/squads",
    emoji: "👥",
    title: "스쿼드 · 멤버 관리",
    summary: "담당 스쿼드의 멤버를 추가·수정·삭제하고 사내 이메일을 연동해요.",
    category: "tool",
    leaderOnly: true,
  },
];

export const GAMES = CONTENT.filter((c) => c.category !== "tool");

export function contentBySlug(slug: string): ContentItem {
  const item = CONTENT.find((c) => c.slug === slug);
  if (!item) throw new Error(`Unknown content slug: ${slug}`);
  return item;
}
