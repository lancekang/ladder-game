import { createLocalStore, useStore } from "./local-store";
import { DARK_THEMES, DEFAULT_THEME, THEMES, THEME_STORAGE_KEY, type ThemeId } from "./theme";

const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);

const themeStore = createLocalStore<ThemeId>(THEME_STORAGE_KEY, (raw) => (isTheme(raw) ? raw : DEFAULT_THEME), () => DEFAULT_THEME);

export const useTheme = () => useStore(themeStore);

export function setTheme(id: ThemeId) {
  themeStore.set(id);
  const root = document.documentElement;
  root.dataset.theme = id;
  // shadcn ui/* components style their dark: variants off this class.
  root.classList.toggle("dark", DARK_THEMES.includes(id));
}
