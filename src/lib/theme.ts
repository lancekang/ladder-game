/**
 * Color themes (server-safe constants). Values live in globals.css under
 * [data-theme="…"]; the client store is in theme-store.ts.
 */
export const THEMES = [
  { id: "lavender", label: "라벤더", description: "따뜻한 종이 + 보라 선택 + 라임 실행", swatch: ["#f8f4e9", "#7458b8", "#dfeb99"] },
  { id: "soda", label: "소다", description: "시원한 민트빛 + 청록 선택 + 피치 실행", swatch: ["#eaf4f4", "#1d7594", "#ffa477"] },
  { id: "night", label: "나이트", description: "어두운 보드 + 밝은 선 + 형광 라임", swatch: ["#16141c", "#ac97f4", "#d6e46f"] },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const DEFAULT_THEME: ThemeId = "lavender";
export const THEME_STORAGE_KEY = "lucky-playground-theme-v1";
export const DARK_THEMES: readonly ThemeId[] = ["night"];

/**
 * Runs in <head> before first paint (see Next's "Preventing flash before
 * hydration" guide), so a saved theme never flashes the default colors.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})||"null");if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)>=0){var r=document.documentElement;r.setAttribute("data-theme",t);if(${JSON.stringify(
  DARK_THEMES,
)}.indexOf(t)>=0)r.classList.add("dark")}}catch(e){}})()`;
