"use client";

import { useEffect } from "react";
import {
  THEME_EVENT_NAME,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getStoredTheme,
} from "@/lib/theme";

export function ThemeSync() {
  useEffect(() => {
    const syncFromStorage = () => {
      const stored = getStoredTheme();
      applyThemeToDocument(stored, { persist: false, broadcast: false });
    };

    syncFromStorage();

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (getStoredTheme() === "system") {
        applyThemeToDocument("system", { persist: false, broadcast: true });
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY || e.key === "theme") {
        const stored = getStoredTheme();
        applyThemeToDocument(stored, { persist: false, broadcast: true });
      }
    };

    mediaQuery.addEventListener?.("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      mediaQuery.removeEventListener?.("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  return null;
}

export { THEME_EVENT_NAME };
