import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../../i18n/useLanguage.js";
import { useEscapeKey } from "../hooks/useEscapeKey.js";
import { ChevronDownIcon, CheckIcon, GlobeIcon } from "./icons.jsx";

/**
 * LanguageSwitcher — English / پښتو / دری.
 *
 *  variant="menu"  compact dropdown for the navbar (listbox pattern).
 *  variant="list"  always-visible radio-style list for the mobile drawer.
 *
 *  tone="dark"   (default) trigger styled for dark surfaces (public navbar).
 *  tone="light"  trigger styled for light surfaces (admin header).
 *
 * Keyboard (menu): Enter/Space/↓ opens; ↑ ↓ Home End move; Enter/Space
 * selects; Escape closes and returns focus to the button; Tab closes.
 * Each option is rendered in its own language/direction (lang + dir) so
 * screen readers pronounce the endonym correctly.
 */
export const LanguageSwitcher = ({
  variant = "menu",
  tone = "dark",
  onChanged,
  className,
  // menuAlign="end" (default): the dropdown's inline-end edge lines up
  // with the button — right for a button at the inline-end edge of the
  // screen (navbar, admin header). menuAlign="start": the dropdown opens
  // toward the page interior — right for a button at the inline-start
  // edge, e.g. the footer selector, whose "end" dropdown used to run
  // off the screen edge on mobile and get cropped.
  // showLabelOnMobile: keep the language name + chevron on phones too,
  // so the footer selector is a properly sized pill on mobile instead
  // of a bare globe icon. The navbar keeps the compact globe-only
  // button on mobile (default false).
  menuAlign = "end",
  showLabelOnMobile = false,
  // menuPlacement="up": the dropdown opens above the button — for the
  // footer selector, so the menu is never cut off at the bottom of
  // the page. Default "down" keeps navbar/admin behaviour unchanged.
  menuPlacement = "down",
}) => {
  const { t } = useTranslation("common");
  const { language, languages, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const optionRefs = useRef([]);
  const listId = useId();

  const currentIndex = Math.max(
    0,
    languages.findIndex((l) => l.code === language),
  );
  const current = languages[currentIndex];

  const choose = async (code) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (code === language || pending) return;
    setPending(true);
    await setLanguage(code);
    setPending(false);
    onChanged?.(code);
  };

  useEscapeKey(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, open);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  // Move real focus onto the active option whenever the list is open.
  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  const openMenu = () => {
    setActiveIndex(currentIndex);
    setOpen(true);
  };

  const onButtonKeyDown = (event) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      openMenu();
    }
  };

  const onOptionKeyDown = (event, index) => {
    const last = languages.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex(index === last ? 0 : index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex(index === 0 ? last : index - 1);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(languages[index].code);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
    }
  };

  if (variant === "list") {
    return (
      <div
        role="radiogroup"
        aria-label={t("language.label")}
        aria-busy={pending}
        className={clsx("flex flex-col gap-1", className)}
      >
        {languages.map((l) => {
          const selected = l.code === language;
          return (
            <button
              key={l.code}
              type="button"
              role="radio"
              aria-checked={selected}
              lang={l.htmlLang}
              dir={l.dir}
              disabled={pending}
              onClick={() => choose(l.code)}
              className={clsx(
                "flex items-center justify-between rounded-xl px-4 py-3 text-[15px] font-medium transition-colors",
                selected
                  ? "bg-brass/10 text-brass-dark"
                  : "text-bone hover:bg-graphite-100",
              )}
            >
              <span>{l.label}</span>
              {selected && <CheckIcon className="h-4 w-4" />}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={clsx("relative shrink-0", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${t("language.label")}: ${current.label}`}
        aria-busy={pending}
        disabled={pending}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onButtonKeyDown}
        className={clsx(
          "flex h-10 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-medium transition-colors disabled:opacity-60 lg:h-9",
          tone === "light"
            ? "text-[#45443D] hover:bg-[#F5F3EE]"
            : "text-bone hover:bg-graphite-100",
        )}
      >
        <GlobeIcon className="h-[18px] w-[18px]" />
        <span
          lang={current.htmlLang}
          dir={current.dir}
          className={showLabelOnMobile ? "inline" : "hidden sm:inline"}
        >
          {current.label}
        </span>
        <ChevronDownIcon
          className={clsx(
            "h-3.5 w-3.5 transition-transform duration-200",
            showLabelOnMobile ? "block" : "hidden sm:block",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("language.label")}
          className={clsx(
            "absolute z-[70] w-36 max-w-[calc(100vw-2rem)] rounded-xl glass-panel-strong p-1 shadow-xl",
            menuPlacement === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5",
            menuAlign === "start" ? "start-0" : "end-0",
          )}
        >
          {languages.map((l, index) => {
            const selected = l.code === language;
            return (
              <li key={l.code} role="presentation">
                <button
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={index === activeIndex ? 0 : -1}
                  lang={l.htmlLang}
                  dir={l.dir}
                  onClick={() => choose(l.code)}
                  onKeyDown={(event) => onOptionKeyDown(event, index)}
                  className={clsx(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brass/40",
                    selected
                      ? "bg-brass/12 text-brass-dark"
                      : "text-bone hover:bg-graphite-100",
                  )}
                >
                  <span>{l.label}</span>
                  {selected && <CheckIcon className="h-4 w-4" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
