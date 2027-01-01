import { useEffect } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useEscapeKey } from "../../../shared/hooks/useEscapeKey.js";
import { CloseIcon } from "../../../shared/components/icons.jsx";

// Filter & Sort drawer: full-height panel sliding in from the inline-end
// side (right in LTR, mirrored in RTL), starting directly below the
// navbar and extending to the bottom edge with no gaps. The top
// offsets match the navbar heights exactly (128px below lg: logo
// 42 + tabs 34 + search/filter 52; 52px lg   see Navbar.jsx); keep
// them in sync if the navbar changes.
const NAVBAR_TOP_OFFSET = "top-[128px] lg:top-[52px]";

export const FilterSheet = ({
  open,
  onClose,
  title,
  description,
  children,
}) => {
  const { t } = useTranslation("catalog");
  const sheetTitle = title ?? t("filters.sheetTitle");
  useEscapeKey(onClose, open);

  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <div
      className={clsx(
        "fixed inset-0 z-[90]",
        open ? "pointer-events-auto" : "pointer-events-none",
      )}
      role="dialog"
      aria-modal="true"
      aria-label={sheetTitle}
      aria-hidden={!open}
    >
      {/* BACKDROP   below the navbar only, so the navbar stays visible
          and usable above the drawer. */}
      <div
        className={clsx(
          "absolute inset-x-0 bottom-0 bg-graphite-950/65 backdrop-blur-sm transition-opacity duration-300",
          NAVBAR_TOP_OFFSET,
          open ? "opacity-100" : "opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* DRAWER PANEL */}
      <div
        inert={!open}
        className={clsx(
          "absolute end-0 bottom-0 z-10 flex w-[min(92vw,420px)] flex-col overflow-hidden border-s border-card bg-white shadow-[0_24px_80px_rgba(0,0,0,0.3)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          NAVBAR_TOP_OFFSET,
          open ? "translate-x-0" : "ltr:translate-x-full rtl:-translate-x-full",
        )}
        onClick={(event) => event.stopPropagation()}
      >
        {/* HEADER */}
        <SheetHeader
          title={sheetTitle}
          description={description}
          onClose={onClose}
        />

        {/* FILTER CONTENT   the panel fills the drawer, scrolls its own
            fields and keeps Apply/Reset fixed at the bottom. */}
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
};

const SheetHeader = ({ title, description, onClose }) => {
  const { t } = useTranslation("catalog");
  return (
    <header
      className="
      flex
      shrink-0
      items-center
      justify-between
      gap-4
      border-b
      border-card
      bg-white
      px-4
      py-3.5
      sm:px-5
      sm:py-4
    "
    >
      <div className="min-w-0">
        <h2
          className="
          font-display
          text-lg
          font-bold
          leading-tight
          text-bone
          sm:text-xl
        "
        >
          {title}
        </h2>

        {description && (
          <p
            className="
            mt-1
            max-w-sm
            text-xs
            leading-5
            text-ash
            sm:text-sm
          "
          >
            {description}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label={t("filters.closeFilters")}
        className="
        flex
        h-9
        w-9
        shrink-0
        items-center
        justify-center
        rounded-full
        border
        border-card
        bg-white
        text-ash
        transition-all
        duration-200
        hover:border-brass/40
        hover:bg-brass/10
        hover:text-bone
        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-brass/40
        sm:h-10
        sm:w-10
      "
      >
        <CloseIcon className="h-4 w-4 sm:h-[17px] sm:w-[17px]" />
      </button>
    </header>
  );
};
