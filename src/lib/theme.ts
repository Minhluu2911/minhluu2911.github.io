// Light and dark. Shared by the page shell (layout.tsx) and the button (theme-toggle.tsx).

export type Theme = "light" | "dark";

/** Where the visitor's own choice is remembered. Nothing is stored while the site follows the system. */
export const THEME_KEY = "theme";

/** The page colour of each theme, for the bars a phone browser draws around the page. */
export const PAGE_COLOR: Record<Theme, string> = { light: "#ffffff", dark: "#0c0c0c" };

/**
 * Runs before the page is drawn, so the right theme is there from the first frame:
 * the stored choice if there is one, otherwise the system setting.
 */
export const THEME_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}");var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;
