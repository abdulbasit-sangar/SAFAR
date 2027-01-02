import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../../../i18n/useLanguage.js";
import {
  CarSilhouetteIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
} from "../../../shared/components/icons.jsx";
import {
  optimizedImageUrl,
  buildSrcSet,
} from "../../../shared/utils/imagekit.js";

export const ImageGallery = ({ images = [], title }) => {
  const { t } = useTranslation("catalog");
  const [active, setActive] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const thumbsRef = useRef(null);

  // A different vehicle (e.g. via Similar Listings) starts on its
  // first photo, never on a stale index from the previous car.
  useEffect(() => {
    setActive(0);
    setLightboxOpen(false);
  }, [images]);

  // Keep the selected thumbnail visible inside the scrollable row.
  useEffect(() => {
    thumbsRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  if (!images.length) {
    return (
      <div className="aspect-[16/10] bg-graphite-100 border border-card rounded-premium flex items-center justify-center text-steel">
        <CarSilhouetteIcon className="w-24 h-14 text-icon-secondary" />
      </div>
    );
  }

  const activeImage = images[Math.min(active, images.length - 1)];

  return (
    <div>
      {/* Main image: object-contain inside a fixed aspect frame, so
          the vehicle is never stretched, cropped or distorted.
          Clicking opens the existing full-screen viewer. */}
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        aria-label={t("gallery.viewFullScreen")}
        className="relative block w-full max-w-full bg-graphite-100 border border-card rounded-premium overflow-hidden aspect-[16/10] shadow-card cursor-zoom-in"
      >
        <img
          key={activeImage?.public_id || active}
          src={optimizedImageUrl(activeImage?.url, { width: 900 })}
          srcSet={buildSrcSet(activeImage?.url, [480, 640, 900, 1200])}
          sizes="(min-width: 1024px) 640px, 100vw"
          alt={t("gallery.imageAlt", {
            title,
            index: active + 1,
            total: images.length,
          })}
          loading="eager"
          decoding="async"
          className="w-full h-full object-contain mx-auto"
        />
        {images.length > 1 && (
          <span className="ltr-isolate absolute bottom-3 end-3 chip-glass !bg-black/45 !border-white/20 !text-white font-mono normal-case tracking-normal">
            {active + 1} / {images.length}
          </span>
        )}
      </button>

      {/* Thumbnail row directly below the main image: every photo,
          horizontally scrollable both ways, comfortable touch size,
          selected thumbnail ringed in brand blue. */}
      {images.length > 1 && (
        <div
          ref={thumbsRef}
          className="mt-2 sm:mt-2.5 flex max-w-full gap-1.5 sm:gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="listbox"
          aria-label={t("gallery.viewerLabel", { title })}
        >
          {images.map((img, i) => (
            <button
              key={img.public_id || i}
              type="button"
              role="option"
              aria-selected={i === active}
              data-active={i === active}
              onClick={() => setActive(i)}
              aria-label={t("gallery.viewImage", {
                index: i + 1,
                total: images.length,
              })}
              className={clsx(
                "relative h-11 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-graphite-100 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass sm:h-16 sm:w-24",
                i === active
                  ? "border-brass opacity-100 shadow-sm"
                  : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              <img
                src={optimizedImageUrl(img.url, { width: 192 })}
                alt=""
                loading="lazy"
                decoding="async"
                className="block h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <ImageLightbox
          images={images}
          title={title}
          active={active}
          onChangeActive={setActive}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};

/**
 * Full-screen photo viewer. Covers the entire viewport, dims/hides the page
 * behind it, and lets the visitor step through every image for this car
 * with on-screen left/right arrows, the keyboard, or the bottom thumbnail
 * strip.
 */
const ImageLightbox = ({ images, title, active, onChangeActive, onClose }) => {
  const { t } = useTranslation("catalog");
  const { isRtl } = useLanguage();
  const showNav = images.length > 1;

  const goPrev = useCallback(
    () =>
      onChangeActive((current) =>
        current === 0 ? images.length - 1 : current - 1,
      ),
    [images.length, onChangeActive],
  );

  const goNext = useCallback(
    () =>
      onChangeActive((current) =>
        current === images.length - 1 ? 0 : current + 1,
      ),
    [images.length, onChangeActive],
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      // Arrow keys follow what is on screen: the "next" button sits on the
      // left in RTL, so ArrowLeft advances there.
      else if (event.key === "ArrowLeft" && showNav)
        (isRtl ? goNext : goPrev)();
      else if (event.key === "ArrowRight" && showNav)
        (isRtl ? goPrev : goNext)();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, goPrev, goNext, showNav, isRtl]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("gallery.viewerLabel", { title })}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t("gallery.closeViewer")}
        className="absolute top-4 end-4 sm:top-6 sm:end-6 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors duration-200 hover:bg-white/25"
      >
        <CloseIcon className="h-5 w-5 text-white" />
      </button>

      {showNav && (
        <span className="ltr-isolate absolute top-4 start-4 sm:top-6 sm:start-6 z-20 chip-glass !bg-white/15 !border-white/20 !text-white font-mono normal-case tracking-normal">
          {active + 1} / {images.length}
        </span>
      )}

      {showNav && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            goPrev();
          }}
          aria-label={t("gallery.previous")}
          className="absolute start-2 sm:start-6 top-1/2 z-20 flex h-11 w-11 sm:h-14 sm:w-14 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition-colors duration-200 hover:bg-white/25 active:scale-95"
        >
          <ChevronLeftIcon className="h-6 w-6 text-white" />
        </button>
      )}

      <img
        src={optimizedImageUrl(images[active]?.url, { width: 1600 })}
        srcSet={buildSrcSet(images[active]?.url, [640, 900, 1200, 1600, 2000])}
        sizes="100vw"
        alt={t("gallery.imageAlt", {
          title,
          index: active + 1,
          total: images.length,
        })}
        decoding="async"
        className={clsx(
          "object-contain select-none max-w-[96vw]",
          showNav ? "max-h-[82vh] sm:max-h-[86vh]" : "max-h-[96vh]",
        )}
        onClick={(event) => event.stopPropagation()}
      />

      {showNav && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            goNext();
          }}
          aria-label={t("gallery.next")}
          className="absolute end-2 sm:end-6 top-1/2 z-20 flex h-11 w-11 sm:h-14 sm:w-14 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition-colors duration-200 hover:bg-white/25 active:scale-95"
        >
          <ChevronRightIcon className="h-6 w-6 text-white" />
        </button>
      )}

      {showNav && (
        <div
          className="absolute bottom-3 sm:bottom-5 inset-x-0 z-20 flex justify-center px-4"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex gap-2 overflow-x-auto max-w-full py-1 px-1">
            {images.map((img, i) => (
              <button
                key={img.public_id || i}
                type="button"
                onClick={() => onChangeActive(i)}
                aria-label={t("gallery.viewImageN", { index: i + 1 })}
                aria-current={i === active}
                className={clsx(
                  "shrink-0 w-14 h-10 sm:w-16 sm:h-12 rounded-lg overflow-hidden border-2 transition-all duration-200",
                  i === active
                    ? "border-brass shadow-sm"
                    : "border-white/20 opacity-70 hover:opacity-100",
                )}
              >
                <img
                  src={optimizedImageUrl(img.url, { width: 96 })}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="block w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
