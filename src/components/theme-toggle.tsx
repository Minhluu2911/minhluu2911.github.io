"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";
import { PAGE_COLOR, THEME_KEY, type Theme } from "@/lib/theme";

// The site is light or dark. It follows the visitor's system setting until they press this
// button; their choice is then remembered in this browser. Choosing the mode the system is
// already in means "follow the system again", so nothing stays stored.
//
// The first paint is handled by a small script in layout.tsx (see src/lib/theme.ts), which runs
// before the page is drawn. This component keeps things in step afterwards.

const system = (): Theme => (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

function stored(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null; // storage is blocked: the choice lasts until the page is closed
  }
}

function show(theme: Theme, chosen: boolean) {
  document.documentElement.dataset.theme = theme;
  // the colour a phone gives the browser's own bars around the page
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = chosen ? PAGE_COLOR[theme] : PAGE_COLOR[meta.media.includes("dark") ? "dark" : "light"];
  });
}

export function ThemeToggle() {
  useEffect(() => {
    const follow = () => {
      const choice = stored();
      show(choice ?? system(), choice !== null);
    };
    follow();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", follow); // the system switched (for example at sunset)
    window.addEventListener("storage", follow); // the choice was changed in another tab
    return () => {
      media.removeEventListener("change", follow);
      window.removeEventListener("storage", follow);
    };
  }, []);

  function toggle() {
    const next: Theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    const chosen = next !== system();
    try {
      if (chosen) window.localStorage.setItem(THEME_KEY, next);
      else window.localStorage.removeItem(THEME_KEY);
    } catch {
      // storage is blocked
    }
    show(next, chosen);
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label="Switch between light and dark mode" title="Light or dark">
      <Moon className="moon" aria-hidden="true" />
      <Sun className="sun" aria-hidden="true" />
    </button>
  );
}
