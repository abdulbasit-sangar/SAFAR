import { useEffect } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useEscapeKey } from "../../../shared/hooks/useEscapeKey.js";
import { CloseIcon } from "../../../shared/components/icons.jsx";

// Filter & Sort drawer: panel sliding in from the inline-end side
// (right in LTR, mirrored in RTL). Below lg it covers the complete
// right side from top to bottom (top-0 to bottom-0, above the
// header and bottom bar); desktop keeps its previous position
// directly below the navbar (52px lg   see Navbar.jsx).
const NAVBAR_TOP_OFFSET = "top-0 lg:top-[52px]";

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
      {/* BACKDROP   full height below lg with the drawer; on
          desktop it starts below the navbar, which stays visible. */}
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
          "absolute end-0 bottom-0 z-10 flex w-[min(88vw,380px)] flex-col overflow-hidden border-s border-card bg-white shadow-[0_24px_80px_rgba(0,0,0,0.3)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:w-[min(92vw,420px)]",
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
      gap-3
      border-b
      border-card
      bg-white
      px-3.5
      py-2.5
      lg:gap-4
      lg:px-5
      lg:py-4
    "
    >
      <div className="min-w-0">
        <h2
          className="
          font-display
          text-base
          font-bold
          leading-tight
          text-bone
          lg:text-xl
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
        h-8
        w-8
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
        lg:h-10
        lg:w-10
      "
      >
        <CloseIcon className="h-4 w-4 lg:h-[17px] lg:w-[17px]" />
      </button>
    </header>
  );
};
