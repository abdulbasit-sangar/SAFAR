import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import { SunIcon, MoonIcon } from "./icons.jsx";
import { getTheme, toggleTheme, THEME_EVENT, THEMES } from "../theme/theme.js";

/**
 * ThemeToggle — light/dark mode switch. Rendered in the navbar (and the
 * admin header). A single round icon button matching the navbar's other
 * icon buttons (search / favorites): it shows the moon in light mode
 * and the sun in dark mode, and tapping it switches. The choice
 * persists in localStorage and follows the OS preference until the
 * user picks explicitly. Only the presentation changed — the
 * theme-switching behaviour (toggleTheme / THEME_EVENT) is exactly as
 * before.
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
  const Icon = dark ? SunIcon : MoonIcon;
  return (
    <button
      type="button"
      aria-pressed={dark}
      onClick={toggleTheme}
      aria-label={t(dark ? "nav.themeLight" : "nav.themeDark")}
      title={t(dark ? "nav.themeLight" : "nav.themeDark")}
      className={clsx(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass sm:h-10 sm:w-10 lg:h-9 lg:w-9",
        className,
      )}
    >
      <Icon
        className="h-5 w-5 lg:h-[18px] lg:w-[18px]"
        aria-hidden="true"
      />
    </button>
  );
};
