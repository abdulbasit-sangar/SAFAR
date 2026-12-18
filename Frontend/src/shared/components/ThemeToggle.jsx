import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import { SunIcon, MoonIcon } from "./icons.jsx";
import { getTheme, toggleTheme, THEME_EVENT, THEMES } from "../theme/theme.js";

/**
 * ThemeToggle — light/dark mode switch. Rendered in the navbar (and the
 * admin header). A slider-style toggle: a track with a round knob that
 * slides to the end in dark mode and back in light mode, carrying the
 * sun/moon glyph inside the knob. The choice persists in localStorage
 * and follows the OS preference until the user picks explicitly.
 * Only the presentation changed — the theme-switching behaviour
 * (toggleTheme / THEME_EVENT) is exactly as before.
 */
export const ThemeToggle = ({ className = "" }) => {
  const { t } = useTranslation("layout");
  const [theme, setThemeState] = useState(getTheme);

  useEffect(() => {
    const sync = () => setThemeState(getTheme());
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const dark = theme === THEMES.DARK;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={toggleTheme}
      aria-label={t(dark ? "nav.themeLight" : "nav.themeDark")}
      title={t(dark ? "nav.themeLight" : "nav.themeDark")}
      className={clsx(
        "theme-toggle-btn relative flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200",
        dark
          ? "bg-brass"
          : "bg-graphite-100 hover:bg-graphite-800",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          "theme-toggle-knob grid h-5 w-5 place-items-center rounded-full bg-white text-brass-dark shadow transition-transform duration-200",
          dark
  ? "translate-x-[20px] rtl:-translate-x-[20px]"
  : "translate-x-[2px] rtl:-translate-x-[2px]",dark ? "translate-x-[20px]" : "translate-x-[2px]",
        )}
      >
        <SunIcon className="theme-icon theme-icon-sun h-3.5 w-3.5" />
        <MoonIcon className="theme-icon theme-icon-moon h-3.5 w-3.5" />
      </span>
    </button>
  );
};
