/**
 * theme.js — light/dark mode helpers.
 *
 * The initial theme is applied by the inline script in index.html BEFORE
 * first paint (no light/dark flash). Everything here runs after that and
 * only flips `data-theme` on <html> (plus a `dark` class for convenience);
 * every color on the site resolves through CSS variables
 * (see index.css `html[data-theme="dark"]`), so one flip recolors the whole
 * app with no per-component changes. The flip runs inside a View
 * Transition when the browser supports it, so the navbar, hero and page
 * cross-fade as one single image and can never change out of step.
 */
export const THEME_KEY = "safar-theme";
export const THEME_EVENT = "safar:theme-change";
export const THEMES = { LIGHT: "light", DARK: "dark" };

export const getTheme = () => {
  if (typeof document === "undefined") return THEMES.LIGHT;
  const t = document.documentElement.dataset.theme;
  if (t === THEMES.DARK || t === THEMES.LIGHT) return t;
  return document.documentElement.classList.contains("dark")
    ? THEMES.DARK
    : THEMES.LIGHT;
};

const syncMeta = (theme) => {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === THEMES.DARK ? "#121419" : "#14171C");
  }
};

const applyTheme = (theme, persist) => {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === THEMES.DARK);
  root.dataset.theme = theme;
  syncMeta(theme);
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* private mode — theme just won't persist */
    }
  }
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
};

let fallbackTimer = null;

// Fallback for browsers without View Transitions: register the
// transition class first, force a reflow, then flip on the next frames
// so every surface starts its fade in the same frame. The timer is
// reset on every toggle, so a fast double-toggle never cuts a fade.
const applyWithFallbackTransition = (theme, persist) => {
  const root = document.documentElement;
  if (fallbackTimer) window.clearTimeout(fallbackTimer);
  root.classList.add("theme-transition");
  void root.offsetWidth;
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      applyTheme(theme, persist);
      fallbackTimer = window.setTimeout(() => {
        root.classList.remove("theme-transition");
        fallbackTimer = null;
      }, 280);
    });
  });
};

export const setTheme = (theme, { persist = true } = {}) => {
  const next = theme === THEMES.DARK ? THEMES.DARK : THEMES.LIGHT;
  if (typeof document === "undefined") return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (reducedMotion) {
    applyTheme(next, persist);
    return;
  }

  // Preferred path: one View Transition cross-fades the whole viewport
  // (navbar, hero and page together), so nothing can change first or
  // last. Every visual is CSS-driven, so the snapshot is always exact.
  if (typeof document.startViewTransition === "function" && !document.hidden) {
    try {
      document.startViewTransition(() => applyTheme(next, persist));
      return;
    } catch {
      /* fall through to the CSS fallback */
    }
  }

  applyWithFallbackTransition(next, persist);
};

export const toggleTheme = () =>
  setTheme(getTheme() === THEMES.DARK ? THEMES.LIGHT : THEMES.DARK);

// Keep every open tab on the same theme: when another tab stores a new
// choice, apply it here too (without re-persisting it).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_KEY) return;
    if (event.newValue === THEMES.DARK || event.newValue === THEMES.LIGHT) {
      setTheme(event.newValue, { persist: false });
    }
  });
}
