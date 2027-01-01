import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon, CheckIcon, CloseIcon } from "./icons.jsx";

const VISIBLE_ITEM_COUNT = 5;
const ITEM_ROW_HEIGHT = 40;

export const SearchableSelect = ({
  id,
  label,
  labelClassName = "field-label",
  icon: Icon,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  disabledLabel,
  allowClear = true,
  required = false,
  error,
  // Inline-row use (category filter row): `compact` uses the minimal
  // rounded-md, h-11 trigger instead of rounded-xl h-12; `showClearButton`
  // renders a
  // small × inside the field when a value is selected, calling `onClear`
  // when given (otherwise it clears via onChange("")). Both are opt-in
  // every existing use renders exactly as before.
  compact = false,
  showClearButton = false,
  onClear,
  // Filter accordion rows: `autoOpen` opens the dropdown as soon as the
  // field appears, so one click on the row header expands the row AND
  // opens the dropdown   no second click on the field itself. These
  // dropdowns open below the row whenever the list fits there, and
  // only flip above it when space below is too small for a usable
  // list (see updatePosition). Opt-in; every other use opens on
  // trigger click and may flip above exactly as before.
  autoOpen = false,
  // Filter accordion rows: `hideTrigger` removes the placeholder field
  // entirely   clicking the row shows the dropdown list directly.
  // `onClose` fires whenever the dropdown
  // closes ("select" after picking a value, "dismiss" otherwise) so
  // the row can collapse instead of leaving an empty gap. Both opt-in;
  // every other use renders and behaves exactly as before.
  hideTrigger = false,
  onClose,
}) => {
  const { t } = useTranslation();
  const shownPlaceholder = placeholder ?? t("select.any");
  const shownDisabledLabel = disabledLabel ?? t("select.loading");

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    // The panel is exactly as tall as the visible list: up to
    // VISIBLE_ITEM_COUNT rows of ITEM_ROW_HEIGHT, including the
    // clear/placeholder row when it renders.
    const optionRowCount =
      options.length + (allowClear && shownPlaceholder ? 1 : 0);
    const desiredHeight =
      Math.min(VISIBLE_ITEM_COUNT, Math.max(1, optionRowCount)) *
      ITEM_ROW_HEIGHT;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    // Prefer opening below the row. Flip above only when the list
    // cannot fit below and there is more room above   e.g. the Year
    // row, which sits last in the mobile filter window right above
    // the fixed footer, where forcing the panel below squeezed it
    // into a slim strip too short to select from.
    const openBelow =
      spaceBelow >= desiredHeight || spaceBelow >= spaceAbove;

    const availableSpace = openBelow ? spaceBelow : spaceAbove;
    const maxHeight = Math.min(desiredHeight, Math.max(0, availableSpace));

    const width = Math.min(rect.width, window.innerWidth - 24);
    const left = Math.min(
      Math.max(12, rect.left),
      window.innerWidth - width - 12,
    );
    const top = openBelow ? rect.bottom + 6 : rect.top - maxHeight - 6;

    setPosition({
      top: Math.min(
        Math.max(12, top),
        Math.max(12, window.innerHeight - maxHeight - 12),
      ),
      left,
      width,
      maxHeight,
    });
  }, [allowClear, options.length, shownPlaceholder]);

  const openDropdown = useCallback(() => {
    if (disabled) return;

    updatePosition();
    setOpen(true);
  }, [disabled, updatePosition]);

  const closeDropdown = useCallback(
    (reason = "dismiss") => {
      setOpen(false);
      onClose?.(reason);
    },
    [onClose],
  );

  // Auto-open once per mount (see `autoOpen` above). If the field is
  // still disabled (options loading), wait until it enables. Selecting
  // a value, Escape, or an outside click closes the dropdown as usual
  // and it does not reopen until the field remounts (row re-expanded).
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!autoOpen || disabled || autoOpenedRef.current) return;

    autoOpenedRef.current = true;
    openDropdown();
  }, [autoOpen, disabled, openDropdown]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (
        triggerRef.current?.contains(event.target) ||
        panelRef.current?.contains(event.target)
      ) {
        return;
      }

      closeDropdown();
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") closeDropdown();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition, closeDropdown]);

  const handleSelect = (nextValue) => {
    onChange(nextValue);
    closeDropdown("select");
  };

  const triggerCommonProps = {
    type: "button",
    id,
    ref: triggerRef,
    onClick: () => (open ? closeDropdown() : openDropdown()),
    disabled,
    "aria-haspopup": "listbox",
    "aria-expanded": open,
    "aria-required": required || undefined,
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-error` : undefined,
  };

  return (
    <div>
      {!Icon && (
        <>
          {label && (
            <label htmlFor={id} className={labelClassName}>
              {label}
              {required && <span className="text-danger ms-1">*</span>}
            </label>
          )}

          {hideTrigger && !disabled ? (
            // Accordion rows: no placeholder field at all   this
            // zero-height anchor only positions the dropdown panel
            // directly under the row header. The panel itself is the
            // whole UI. A disabled field
            // (options loading, Model before Brand) still renders
            // below so the user sees why nothing opened.
            <div ref={triggerRef} id={id} aria-hidden="true" className="h-0" />
          ) : (
            <div className="relative">
              <button
                {...triggerCommonProps}
                className={clsx(
                  "w-full px-3.5 flex items-center justify-between gap-2 bg-white/70 border border-card",
                  compact
                    ? "h-11 rounded-md text-sm transition-colors backdrop-blur-sm"
                    : "h-12 rounded-xl text-sm transition-colors backdrop-blur-sm",
                  "focus:outline-none focus:border-brass focus:ring-2 focus:ring-brass/20 focus:bg-white",
                  disabled
                    ? "cursor-not-allowed opacity-70"
                    : "hover:border-brass/50",
                  error &&
                    "border-danger focus:border-danger focus:ring-danger/20",
                )}
              >
                <span
                  className={clsx(
                    "truncate text-start",
                    selectedOption ? "text-bone" : "text-ash",
                    showClearButton && selectedOption && !disabled && "pe-9",
                  )}
                >
                  {disabled
                    ? shownDisabledLabel
                    : selectedOption
                      ? selectedOption.label
                      : shownPlaceholder}
                </span>

                <ChevronDownIcon
                  className={clsx(
                    "h-4 w-4 text-ash shrink-0 transition-transform duration-200",
                    open && "rotate-180",
                  )}
                />
              </button>

              {showClearButton && selectedOption && !disabled && (
                <button
                  type="button"
                  onClick={() => (onClear ? onClear() : onChange(""))}
                  aria-label={t("select.clear")}
                  className="absolute end-9 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-ash transition-colors hover:bg-graphite-950/5 hover:text-bone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/40"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </>
      )}

      {error && !Icon && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 text-xs text-danger"
        >
          {error}
        </p>
      )}

      {Icon && (
        <button
          {...triggerCommonProps}
          aria-label={label}
          className={clsx(
            "w-full h-12 px-4 flex items-center gap-3 bg-white/70 border border-card",
            "rounded-xl text-sm transition-colors backdrop-blur-sm text-start",
            "focus:outline-none focus:border-brass focus:ring-2 focus:ring-brass/20 focus:bg-white",
            disabled
              ? "cursor-not-allowed opacity-70"
              : "hover:border-brass/50",
          )}
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-graphite-950/5 text-bone"
            aria-hidden="true"
          >
            <Icon className="h-[18px] w-[18px]" />
          </span>

          <span className="flex min-w-0 flex-1 flex-col items-start leading-tight">
            {label && (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-ash">
                {label}
              </span>
            )}

            <span
              className={clsx(
                "w-full truncate",
                selectedOption ? "text-bone" : "text-ash",
              )}
            >
              {disabled
                ? shownDisabledLabel
                : selectedOption
                  ? selectedOption.label
                  : shownPlaceholder}
            </span>
          </span>

          <ChevronDownIcon
            className={clsx(
              "h-4 w-4 text-ash shrink-0 transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </button>
      )}

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            role="listbox"
            style={{
              position: "fixed",
              top: position.top,
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
            }}
            className="z-[200] glass-panel-strong rounded-xl overflow-hidden flex flex-col p-0"
          >
            <ul
              className="m-0 list-none overflow-y-auto p-0"
              style={{
                maxHeight: ITEM_ROW_HEIGHT * VISIBLE_ITEM_COUNT,
              }}
            >
              {allowClear && Boolean(shownPlaceholder) && (
                <li>
                  <button
                    type="button"
                    onClick={() => handleSelect("")}
                    className={clsx(
                      "w-full flex items-center justify-between gap-2 px-4 h-10 text-sm text-start transition-colors",
                      !value
                        ? "text-brass-dark font-semibold"
                        : "text-bone hover:bg-brass/8",
                    )}
                  >
                    <span className="truncate">{shownPlaceholder}</span>

                    {!value && <CheckIcon className="h-4 w-4 shrink-0" />}
                  </button>
                </li>
              )}

              {options.length ? (
                options.map((opt) => (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => handleSelect(opt.value)}
                      className={clsx(
                        "w-full flex items-center justify-between gap-2 px-4 h-10 text-sm text-start transition-colors",
                        value === opt.value
                          ? "text-brass-dark font-semibold"
                          : "text-bone hover:bg-brass/8",
                      )}
                    >
                      <span className="truncate">{opt.label}</span>

                      {value === opt.value && (
                        <CheckIcon className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-4 py-3 text-sm text-ash">
                  {t("select.noMatches")}
                </li>
              )}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  );
};
