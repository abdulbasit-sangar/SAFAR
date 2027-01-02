import { Children, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../../i18n/useLanguage.js";
import { useOptionLabel } from "../../i18n/optionLabels.js";
import { Badge } from "./Badge.jsx";
import { SoldRibbon, SoldSrLabel } from "./SoldRibbon.jsx";
import { FavoriteButton } from "./FavoriteButton.jsx";
import {
  CarSilhouetteIcon,
  CalendarIcon,
  FuelIcon,
  GaugeIcon,
  MapPinIcon,
  CameraIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HashIcon,
  PhoneIcon,
  WhatsappBrandIcon,
} from "./icons.jsx";
import { LOCATION_USA_AUCTION } from "../constants/locations.js";
import { formatSaleTime } from "../utils/saleTime.js";
import { usaEstimatedTotal } from "../utils/expenseTotals.js";

import {
  carTitle,
  formatMileage,
  formatNumber,
  formatPrice,
  isolateLtr,
  getPrimaryImage,
  publicCarLocation,
} from "../utils/format.js";

import { optimizedImageUrl, buildSrcSet } from "../utils/imagekit.js";

// Compact cards show the currency symbol in front of the amount ("$ 27,000").
const PREFIX_CURRENCIES = { USD: "$", EUR: "€" };

const compactPrice = (price, currency = "USD") => {
  if (price === undefined || price === null) return " ";
  const amount = formatNumber(price);
  const prefix = PREFIX_CURRENCIES[currency] || currency || "";
  return isolateLtr(`${prefix} ${amount}`.trim());
};

/**
 * variant="default"   the original card (used by Home, Search, Favorites…).
 * variant="compact"   smaller listing card: price first, then title, then the
 *                     spec chips (year / mileage / fuel / location / VIN).
 *                     Used by the catalog tabs and the All listings page.
 */
export const CarCard = ({
  car,
  premium = false,
  sponsored = false,
  variant = "default",
}) => {
  const { t } = useTranslation();
  const label = useOptionLabel();
  const compact = variant === "compact";
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const imageUrls = (car?.images || []).map((img) => img?.url).filter(Boolean);

  const image = imageUrls[activeImageIndex] || getPrimaryImage(car);

  const mileage = formatMileage(car.mileage, car.mileageUnit);

  // USA cards show the entered address (or "USA"), never the province
  // label   see publicCarLocation.
  const location = publicCarLocation(car);
  const fuelTypeLabel = label("fuelType", car.fuelType);
  const imageTotal = imageUrls.length;
  const showImageNavigation = imageTotal > 1;

  // USA Auction Cars listings show the sale time, lot number and a link
  // to the original auction instead of the VIN chip.
  const isUsa = car.province === LOCATION_USA_AUCTION;
  const saleTime = isUsa ? formatSaleTime(car.saleTime) : "";
  // USA cards show the estimated total cost in the price area, never the
  // static price (see the price blocks below).
  const usaTotal = isUsa ? usaEstimatedTotal(car) : null;

  // The card itself is a link to the detail page; the auction link must
  // open the Copart URL in a new tab instead. stopPropagation keeps the
  // outer link from navigating, and the URL is opened explicitly because
  // the default navigation is prevented.
  const handleAuctionLinkClick = (event) => {
    event.stopPropagation();
    event.preventDefault();
    if (car.directLink) {
      window.open(car.directLink, "_blank", "noopener,noreferrer");
    }
  };

  // Shared by both variants: sale time, lot number and the link to the
  // original auction. Rendered below the spec chips.
  const usaInfo =
    isUsa && (saleTime || car.lotNumber || car.directLink) ? (
      <div className="mt-2.5 space-y-2">
        {saleTime && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-bone">
            <CalendarIcon className="h-3.5 w-3.5 text-icon-secondary" />
            <span dir="ltr">{saleTime}</span>
          </p>
        )}
        {car.lotNumber && (
          <span className="chip-glass">
            <HashIcon className="h-3.5 w-3.5 text-icon-secondary" />
            {t("details.auctionLotNumber", { ns: "catalog" })}: {car.lotNumber}
          </span>
        )}
        {car.directLink && (
          <a
            href={car.directLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleAuctionLinkClick}
            className="block text-xs font-semibold text-brass-dark hover:underline"
          >
            {t("details.viewOriginalAuction", { ns: "catalog" })}
          </a>
        )}
      </div>
    ) : null;


  // Mobile Call / Chat buttons. Numbers come from the listing itself
  // (Car.sellerPhone / Car.sellerWhatsapp, sent by the public card
  // projections). Buttons render only when a usable number exists.
  const digitsOnly = (phone) =>
    (phone || "").replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  const callDigits = digitsOnly(car.sellerPhone);
  const whatsappDigits = digitsOnly(car.sellerWhatsapp || car.sellerPhone);
  const hasCall = callDigits.replace("+", "").length >= 7;
  const hasWhatsapp = whatsappDigits.replace("+", "").length >= 7;

  // The whole card is a Link, so these are buttons (never nested anchors)
  // that stop the card navigation before dialling / opening WhatsApp.
  const handleCall = (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.location.href = `tel:${callDigits}`;
  };
  const handleWhatsapp = (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.open(
      `https://wa.me/${whatsappDigits.replace("+", "")}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const contactButtons =
    hasCall || hasWhatsapp ? (
      <div className="mt-3 flex gap-2 lg:hidden">
        {hasCall && (
          <button
            type="button"
            onClick={handleCall}
            aria-label={t("carCard.callSeller")}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-brand px-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <PhoneIcon className="h-4 w-4 text-white" aria-hidden="true" />
            {t("carCard.call")}
          </button>
        )}
        {hasWhatsapp && (
          <button
            type="button"
            onClick={handleWhatsapp}
            aria-label={t("carCard.chatSeller")}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-[#25D366] px-3 text-sm font-semibold text-white shadow-sm transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366]"
          >
            <WhatsappBrandIcon className="h-[18px] w-[18px]" />
            {t("carCard.chat")}
          </button>
        )}
      </div>
    ) : null;

  useEffect(() => {
    setActiveImageIndex(0);
  }, [car?._id]);

  const handlePrevious = (event) => {
    event.preventDefault();
    event.stopPropagation();

    setActiveImageIndex((current) =>
      current === 0 ? imageUrls.length - 1 : current - 1,
    );
  };

  const handleNext = (event) => {
    event.preventDefault();
    event.stopPropagation();

    setActiveImageIndex((current) =>
      current === imageUrls.length - 1 ? 0 : current + 1,
    );
  };

  return (
    <Link
      to={`/cars/${car._id}`}
      className={clsx(
        "group flex h-full flex-col overflow-hidden",
        compact ? "rounded-md" : "rounded-lg",
        "border border-card bg-card",
        premium && "border-brass/20",
        "shadow-card",
        // Flat 2D card: hover adds a little shadow only. The card never
        // moves, lifts or scales.
        "transition-[box-shadow,border-color] duration-300 ease-out",
        "hover:border-brass/40",
        "hover:shadow-card-hover",
        "focus-visible:outline-none focus-visible:ring-2",
        "focus-visible:ring-brass/50",
      )}
    >
      {/* IMAGE */}
      <div
        className={clsx(
          "relative overflow-hidden bg-graphite-100",
          compact
            ? "aspect-[16/9] sm:aspect-[16/10]"
            : "aspect-[16/10] sm:aspect-[4/3]",
        )}
      >
        {image ? (
          <img
            src={optimizedImageUrl(image, {
              width: 480,
            })}
            srcSet={buildSrcSet(image)}
            sizes={
              compact
                ? "(min-width: 1536px) 20vw, (min-width: 1280px) 25vw, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 90vw"
                : "(min-width: 1280px) 300px, (min-width: 640px) 45vw, 90vw"
            }
            alt={carTitle(car)}
            loading="lazy"
            decoding="async"
            width={480}
            height={compact ? 300 : 360}
            className={clsx(
              "h-full w-full object-cover",
              car.isSold && "grayscale-[35%] opacity-90",
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-steel">
            <CarSilhouetteIcon className="h-10 w-16 text-icon-secondary" />
          </div>
        )}

        {/* Image bottom gradient */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/35 via-black/5 to-transparent opacity-70" />

        <SoldRibbon sold={car.isSold} />
        <SoldSrLabel sold={car.isSold} />

        {/* Image navigation */}
        {showImageNavigation && (
          <>
            <button
              type="button"
              onClick={handlePrevious}
              aria-label={t("carCard.previousImage")}
              className="absolute start-1 top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center bg-transparent text-white opacity-0 transition-all duration-200 group-hover:opacity-100 hover:scale-110 active:scale-95 sm:start-1.5"
            >
              <ChevronLeftIcon
                strokeWidth={2.5}
                className="h-8 w-8 text-brass-dark [filter:drop-shadow(0_0_2px_rgba(255,255,255,1))_drop-shadow(0_0_4px_rgba(255,255,255,1))_drop-shadow(0_0_8px_rgba(255,255,255,1))]"
              />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label={t("carCard.nextImage")}
              className="absolute end-1 top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center bg-transparent text-white opacity-0 transition-all duration-200 group-hover:opacity-100 hover:scale-110 active:scale-95 sm:end-1.5"
            >
              <ChevronRightIcon
                strokeWidth={2.5}
                className="h-8 w-8 text-brass-dark [filter:drop-shadow(0_0_2px_rgba(255,255,255,1))_drop-shadow(0_0_4px_rgba(255,255,255,1))_drop-shadow(0_0_8px_rgba(255,255,255,1))]"
              />
            </button>
          </>
        )}

        {/* Image count */}
        {imageTotal > 0 && (
          <div className="absolute start-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-black/35 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-sm backdrop-blur-md">
            <CameraIcon className="h-3.5 w-3.5 text-white" />
            {imageTotal}
          </div>
        )}

        {/* Favorite */}
        <FavoriteButton
          carId={car._id}
          size="sm"
          className="absolute end-3 top-3 z-10 border border-white/40 bg-white/75 shadow-lg backdrop-blur-md"
        />
      </div>

      {/* CONTENT */}
      {compact ? (
        <div className="flex flex-1 flex-col p-3 sm:p-4">
          <p className="font-display text-lg font-bold leading-tight text-brass-dark sm:text-xl">
            {isUsa
              ? compactPrice(usaTotal, "USD")
              : compactPrice(car.price, car.currency)}
          </p>
          {isUsa && (
            <p className="mt-0.5 text-xs text-ash">
              {t("details.estimatedTotal", { ns: "catalog" })}
            </p>
          )}

          <h3 className="mt-1.5 truncate font-display text-[15px] font-bold leading-snug text-card sm:text-base">
            {carTitle(car)}
          </h3>

          {(car.year ||
            mileage ||
            fuelTypeLabel ||
            location ||
            car.registrationNumber ||
            (car.vin && !isUsa)) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {car.year && (
                <span className="chip-glass">
                  <CalendarIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {car.year}
                </span>
              )}

              {mileage && (
                <span className="chip-glass">
                  <GaugeIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {mileage}
                </span>
              )}

              {fuelTypeLabel && (
                <span className="chip-glass">
                  <FuelIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {fuelTypeLabel}
                </span>
              )}

              {location && (
                <span className="chip-glass">
                  <MapPinIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {location}
                </span>
              )}

              {car.registrationNumber && (
                <span
                  className="chip-glass font-mono"
                  title={car.registrationNumber}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-icon-secondary">
                    {t("specs.registrationNumberShort", { ns: "catalog" })}
                  </span>
                  <span className="ltr-isolate">{car.registrationNumber}</span>
                </span>
              )}

              {car.vin && !isUsa && (
                <span className="chip-glass font-mono" title={car.vin}>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-icon-secondary">
                    VIN
                  </span>
                  {car.vin}
                </span>
              )}
            </div>
          )}
          {usaInfo}
          {contactButtons}
        </div>
      ) : (
        <div className={clsx("flex flex-1 flex-col p-3.5 sm:p-5")}>
          <div className="min-w-0">
            <h3 className="truncate font-display text-base font-semibold leading-snug text-card sm:text-lg">
              {carTitle(car)}
            </h3>

            <p className="mt-1.5 font-mono text-base font-semibold text-brass-dark">
              {isUsa
                ? formatPrice(usaTotal, "USD")
                : formatPrice(car.price, car.currency)}
            </p>
            {isUsa && (
              <p className="mt-0.5 text-xs text-ash">
                {t("details.estimatedTotal", { ns: "catalog" })}
              </p>
            )}
          </div>

          {(car.year ||
            mileage ||
            fuelTypeLabel ||
            location ||
            car.registrationNumber ||
            (car.vin && !isUsa)) && (
            <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-5">
              {car.year && (
                <span className="chip-glass">
                  <CalendarIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {car.year}
                </span>
              )}

              {mileage && (
                <span className="chip-glass">
                  <GaugeIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {mileage}
                </span>
              )}

              {fuelTypeLabel && (
                <span className="chip-glass">
                  <FuelIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {fuelTypeLabel}
                </span>
              )}

              {location && (
                <span className="chip-glass">
                  <MapPinIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  {location}
                </span>
              )}

              {car.registrationNumber && (
                <span
                  className="chip-glass font-mono"
                  title={car.registrationNumber}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-icon-secondary">
                    {t("specs.registrationNumberShort", { ns: "catalog" })}
                  </span>
                  <span className="ltr-isolate">{car.registrationNumber}</span>
                </span>
              )}

              {car.vin && !isUsa && (
                <span className="chip-glass font-mono" title={car.vin}>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-icon-secondary">
                    VIN
                  </span>
                  {car.vin}
                </span>
              )}
            </div>
          )}
          {usaInfo}
          {contactButtons}
        </div>
      )}
    </Link>
  );
};

/**
 * CarCardGrid   responsive vehicle listing grid.
 *
 * Mobile:       1 column
 * Small:        2 columns
 * Medium:       3 columns
 * Large:        4 columns
 *
 * Keeps the existing outer container and its horizontal spacing untouched.
 */
export const CarCardGrid = ({ children, dense = false }) => (
  <div
    className={
      dense
        ? "grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
        : "grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 sm:gap-6 md:grid-cols-3 lg:grid-cols-4"
    }
  >
    {children}
  </div>
);

/**
 * CarCardRow   one horizontally scrollable row of cards (used by the
 * Sponsored section). Scrolls both ways with: touch swipe, trackpad /
 * shift+wheel, mouse click-and-drag, and the left/right arrow buttons.
 * Must sit inside a `.container-listing` (it bleeds into that padding).
 */
export const CarCardRow = ({
  children,
  label,
  // Card width inside the row. The default keeps the Sponsored row exactly
  // as it is; Promoted passes the All Cars grid widths.
  cardWidthClass = "w-[250px] sm:w-[270px] lg:w-[290px]",
}) => {
  const { t } = useTranslation();
  const { isRtl } = useLanguage();
  const rowLabel = label ?? t("carRow.defaultLabel");
  const scrollerRef = useRef(null);
  const trackRef = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startLeft: 0 });

  // "start" / "end" follow reading direction (left/right in English,
  // right/left in Pashto and Dari).
  const [canStart, setCanStart] = useState(false);
  const [canEnd, setCanEnd] = useState(false);
  const [dragging, setDragging] = useState(false);

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    // scrollLeft is 0 at the start edge in both directions but goes negative
    // in RTL, so measure the distance travelled from the start edge.
    const travelled = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setCanStart(travelled > 4);
    setCanEnd(travelled < max - 4);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const track = trackRef.current;
    if (!scroller) return undefined;

    updateEdges();
    scroller.addEventListener("scroll", updateEdges, { passive: true });
    window.addEventListener("resize", updateEdges);

    // Re-check when the viewport OR the amount of content changes.
    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateEdges);
      observer.observe(scroller);
      if (track) observer.observe(track);
    }

    return () => {
      scroller.removeEventListener("scroll", updateEdges);
      window.removeEventListener("resize", updateEdges);
      observer?.disconnect();
    };
  }, [updateEdges]);

  const scrollByPage = (direction) => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      // direction: -1 = toward the start, 1 = toward the end. Physically, the
      // end is to the left in RTL, so the sign flips.
      left: (isRtl ? -direction : direction) * el.clientWidth * 0.85,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  // Mouse drag only   touch and pen use the browser's native scrolling.
  const handlePointerDown = (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const el = scrollerRef.current;
    if (!el) return;
    drag.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startLeft: el.scrollLeft,
    };
  };

  const handlePointerMove = (event) => {
    const state = drag.current;
    const el = scrollerRef.current;
    if (!state.active || !el) return;

    const deltaX = event.clientX - state.startX;
    if (!state.moved) {
      if (Math.abs(deltaX) < 6) return;
      state.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    el.scrollLeft = state.startLeft - deltaX;
  };

  const endDrag = (event) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  // A drag must not be treated as a click on the card underneath.
  const handleClickCapture = (event) => {
    if (drag.current.moved) {
      event.preventDefault();
      event.stopPropagation();
      drag.current.moved = false;
    }
  };

  const arrowClass =
    "absolute top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full glass-panel-strong text-bone shadow-lg transition-all duration-200 hover:scale-105 active:scale-95 sm:flex";

  return (
    <div className="relative">
      {canStart && (
        <button
          type="button"
          onClick={() => scrollByPage(-1)}
          aria-label={t("carRow.scrollPrevious", { label: rowLabel })}
          className={clsx(arrowClass, "start-1")}
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
      )}

      {canEnd && (
        <button
          type="button"
          onClick={() => scrollByPage(1)}
          aria-label={t("carRow.scrollNext", { label: rowLabel })}
          className={clsx(arrowClass, "end-1")}
        >
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      )}

      <div
        ref={scrollerRef}
        role="region"
        aria-label={rowLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={handleClickCapture}
        onDragStart={(event) => event.preventDefault()}
        className={clsx(
          "no-scrollbar -mx-3 overflow-x-auto overscroll-x-contain scroll-ps-3 sm:-mx-4 sm:scroll-ps-4 lg:-mx-5 lg:scroll-ps-5",
          dragging ? "cursor-grabbing snap-none" : "snap-x snap-proximity",
        )}
      >
        <div
          ref={trackRef}
          className="flex w-max gap-3 px-3 pb-4 pt-1 sm:gap-4 sm:px-4 lg:px-5"
        >
          {Children.map(children, (child) => (
            <div
              className={`flex shrink-0 snap-start ${cardWidthClass} [&>*]:min-w-0 [&>*]:flex-1`}
            >
              {child}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
