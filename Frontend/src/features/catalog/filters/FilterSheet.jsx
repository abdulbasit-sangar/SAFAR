import { useEffect } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useEscapeKey } from "../../../shared/hooks/useEscapeKey.js";
import { CloseIcon } from "../../../shared/components/icons.jsx";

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
        "fixed inset-0 z-[90] grid place-items-center",
        "px-3 py-6 sm:px-5 sm:py-10 lg:px-6",
        "transition-opacity duration-300",
        open
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none opacity-0",
      )}
      role="dialog"
      aria-modal="true"
      aria-label={sheetTitle}
      aria-hidden={!open}
    >
      {/* BACKDROP */}
      <div
        className="
          absolute
          inset-0
          bg-graphite-950/65
          backdrop-blur-sm
          transition-opacity
          duration-300
        "
        onClick={onClose}
        aria-hidden="true"
      />

      {/* FILTER CARD */}
      <div
        className={clsx(
          `
            relative
            z-10
            flex
            w-full
            max-w-[460px]
            sm:max-w-[520px]
            max-h-[min(640px,calc(100dvh-3rem))]
sm:max-h-[min(680px,calc(100dvh-5rem))]
            flex-col
            overflow-hidden
            rounded-2xl
            border
            border-card
            bg-white
            shadow-[0_24px_80px_rgba(0,0,0,0.3)]
            transition-all
            duration-300
            ease-[cubic-bezier(0.22,1,0.36,1)]
          `,
          open
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-[0.98] opacity-0",
        )}
        onClick={(event) => event.stopPropagation()}
      >
        {/* HEADER */}
        <SheetHeader
          title={sheetTitle}
          description={description}
          onClose={onClose}
        />

        {/* FILTER CONTENT — the panel fills the card, scrolls its own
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
      lg:px-6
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