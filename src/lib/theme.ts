export type ThemeOption = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "app_theme";
export const THEME_EVENT_NAME = "app-theme-change";

export function getStoredTheme(): ThemeOption {
  if (typeof window === "undefined") return "light";
  try {
    const saved =
      localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem("theme");
    if (saved === "dark" || saved === "light" || saved === "system") {
      return saved;
    }
  } catch {}
  return "light";
}

export function resolveEffectiveTheme(theme: ThemeOption): "light" | "dark" {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

export function applyThemeToDocument(
  theme: ThemeOption,
  options?: { persist?: boolean; broadcast?: boolean }
): "light" | "dark" {
  const persist = options?.persist ?? true;
  const broadcast = options?.broadcast ?? true;
  const effective = resolveEffectiveTheme(theme);

  if (typeof window === "undefined") return effective;

  const root = document.documentElement;
  root.classList.toggle("dark", effective === "dark");
  root.classList.toggle("light", effective !== "dark");
  root.style.colorScheme = effective;

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      localStorage.setItem("theme", effective);
    } catch {}
  }

  if (broadcast) {
    window.dispatchEvent(
      new CustomEvent(THEME_EVENT_NAME, {
        detail: { theme, effective },
      })
    );
  }

  return effective;
}
