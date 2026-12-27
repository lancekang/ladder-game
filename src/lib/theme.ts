/**
 * Color themes (server-safe constants). Values live in globals.css under
 * [data-theme="…"]; the client store is in theme-store.ts.
 */
export const THEMES = [
  { id: "lavender", label: "라벤더", description: "라일락 유리와 라임빛 포인트", swatch: ["#f0edff", "#7458b8", "#dfeb99"] },
  { id: "soda", label: "소다", description: "맑은 물빛과 피치 포인트", swatch: ["#eaf4f4", "#1d7594", "#ffa477"] },
  { id: "night", label: "나이트", description: "밤하늘과 오로라빛 포인트", swatch: ["#16141c", "#ac97f4", "#d6e46f"] },
  {id:"neon",label:"네온 아케이드",description:"청록 네온과 핑크",swatch:["#070a14","#22f3e6","#ff4fd8"]},
  {id:"sakura",label:"벚꽃",description:"벚꽃빛 유리와 자주색",swatch:["#fcf4f7","#c93870","#7c3aed"]},
  {id:"midnight",label:"미드나잇 블루",description:"짙은 남색과 골드",swatch:["#060b18","#60a5fa","#f5b942"]},
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const DEFAULT_THEME: ThemeId = "lavender";
export const THEME_STORAGE_KEY = "lucky-playground-theme-v1";
export const DARK_THEMES: readonly ThemeId[] = ["night","neon","midnight"];

/**
 * Runs in <head> before first paint (see Next's "Preventing flash before
 * hydration" guide), so a saved theme never flashes the default colors.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})||"null");if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)>=0){var r=document.documentElement;r.setAttribute("data-theme",t);if(${JSON.stringify(
  DARK_THEMES,
)}.indexOf(t)>=0)r.classList.add("dark")}}catch(e){}})()`;
