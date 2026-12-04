"use client";

import { useCallback, useEffect, useState } from "react";

export const THEME_STORAGE_KEY = "floxa_theme";
export const THEME_EVENT = "floxa:theme-change";

export function normalizeTheme(value) {
  return value === "night" || value === "dark" ? "night" : "light";
}

export function readStoredTheme() {
  if (typeof window === "undefined") {
    return "light";
  }
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "light";
  }
}

export function applyTheme(nextTheme) {
  const normalized = normalizeTheme(nextTheme);
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", normalized);
    document.documentElement.style.colorScheme = normalized === "night" ? "dark" : "light";
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors in restricted browsing contexts.
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function useTheme() {
  const [theme, setThemeState] = useState("light");

  useEffect(() => {
    const current =
      typeof document !== "undefined" && document.documentElement.getAttribute("data-theme")
        ? normalizeTheme(document.documentElement.getAttribute("data-theme"))
        : readStoredTheme();

    setThemeState(current);
    document.documentElement.setAttribute("data-theme", current);
    document.documentElement.style.colorScheme = current === "night" ? "dark" : "light";

    const handleThemeEvent = (event) => {
      setThemeState(normalizeTheme(event?.detail));
    };

    const handleStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY) {
        const next = normalizeTheme(event.newValue);
        setThemeState(next);
        document.documentElement.setAttribute("data-theme", next);
        document.documentElement.style.colorScheme = next === "night" ? "dark" : "light";
      }
    };

    window.addEventListener(THEME_EVENT, handleThemeEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, handleThemeEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const setTheme = useCallback((nextTheme) => {
    const normalized = applyTheme(nextTheme);
    setThemeState(normalized);
  }, []);

  const toggleTheme = useCallback(() => {
    const current =
      typeof document !== "undefined"
        ? normalizeTheme(document.documentElement.getAttribute("data-theme"))
        : theme;
    const next = current === "night" ? "light" : "night";
    const normalized = applyTheme(next);
    setThemeState(normalized);
  }, [theme]);

  return {
    theme,
    isNight: theme === "night",
    setTheme,
    toggleTheme,
  };
}
