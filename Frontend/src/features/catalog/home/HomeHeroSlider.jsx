import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from "../../../shared/components/icons.jsx";
import { getTheme, THEME_EVENT, THEMES } from "../../../shared/theme/theme.js";

const HERO_IMAGE = "/Images/Slide1.jpg";
const SLIDE_COUNT = 5;
const AUTOPLAY_MS = 7000;
// First load only: the first slide stays still for this long before the
// normal 7-second autoplay begins, so the page does not start moving
// immediately. Manual arrows/dots/swipe work right away.
const INITIAL_DELAY_MS = 3000;

const SLIDES = [
  {
    id: "intro",
    photo: "hero",
    variant: "dark",
    eyebrowKey: "hero.eyebrow",
    titleAKey: "hero.titleA",
    titleBKey: "hero.titleB",
    subtitleKey: "hero.subtitle",
    ctas: [{ labelKey: "slider.browseCta", to: "/listings" }],
  },
  {
    id: "imported",
    photo: "/Images/Banner AFG Imported.jpg",
    variant: "light",
    eyebrowKey: "slider.slides.imported.eyebrow",
    titleKey: "slider.slides.imported.title",
    subtitleKey: "slider.slides.imported.subtitle",
    positionClass: "object-center",
    ctas: [{ labelKey: "slider.slides.imported.cta", to: "/imported-cars" }],
  },
  {
    id: "dubai",
    photo: "/Images/Slide3.jpg",
    variant: "dark",
    eyebrowKey: "slider.slides.dubai.eyebrow",
    titleKey: "slider.slides.dubai.title",
    subtitleKey: "slider.slides.dubai.subtitle",
    positionClass: "object-center",
    ctas: [{ labelKey: "slider.slides.dubai.cta", to: "/dubai-cars" }],
  },
  {
    id: "upcoming",
    photo: "/Images/Slide2.jpg",
    variant: "light",
    eyebrowKey: "slider.slides.upcoming.eyebrow",
    titleKey: "slider.slides.upcoming.title",
    subtitleKey: "slider.slides.upcoming.subtitle",
    // Phones only: cover crops the sky/sand, not the car. Desktop keeps
    // object-center (see the md: override on the <img> below).
    positionClass: "object-[50%_58%] md:object-center",
    ctas: [
      {
        labelKey: "slider.slides.upcoming.ctaAmerica",
        to: "/on-the-way/from-america-to-herat",
      },
      {
        labelKey: "slider.slides.upcoming.ctaDubai",
        to: "/on-the-way/from-dubai-to-herat",
        secondary: true,
      },
    ],
  },
  {
    id: "usa-auction",
    photo: "/Images/Banner USA auction car.jpg",
    variant: "dark",
    eyebrowKey: "slider.slides.usaAuction.eyebrow",
    titleKey: "slider.slides.usaAuction.title",
    subtitleKey: "slider.slides.usaAuction.subtitle",
    positionClass: "object-center",
    ctas: [
      { labelKey: "slider.slides.usaAuction.cta", to: "/usa-auction-cars" },
    ],
  },
];

// Infinite loop: the track carries a clone of the last slide before the
// first slide and a clone of the first slide after the last slide, so
// every forward step   including the wrap from the last slide back to
// the first   is the same one-slide move in the same direction. When a
// clone finishes sliding into view, the track snaps back to the real
// slide with the transition switched off; the clone and the real slide
// look identical, so the snap is invisible and the loop never ends,
// never jumps back, and never reverses.
const TRACK_SLIDES = [
  { ...SLIDES[SLIDE_COUNT - 1], key: "clone-last", clone: true },
  ...SLIDES.map((slide) => ({
    ...slide,
    key: slide.id,
    clone: false,
  })),
  { ...SLIDES[0], key: "clone-first", clone: true },
];

const VARIANTS = {
  dark: {
    band: (isRtl) =>
      `linear-gradient(to ${isRtl ? "left" : "right"}, #080F1E 0%, #142747 55%, #1E40AF 100%)`,
    shape1: "bg-[#FFFFFF]/[0.07]",
    shape2: "bg-[#93C5FD]/35",
    ribbon: "bg-[#60A5FA]/20",
    heading: "text-white",
    accent: "text-[#93C5FD]",
    subtitle: "text-white/85",
    cta: "bg-graphite-950 text-brand-dark hover:bg-brand-pale",
    ctaSecondary:
      "border border-white/50 bg-white/10 text-white hover:bg-white/20",
    dotActive: "bg-white",
    dotIdle: "bg-white/40 hover:bg-white/70",
  },
  light: {
    band: (isRtl) =>
      `linear-gradient(to ${isRtl ? "left" : "right"}, #F8FAFC 0%, #EFF6FF 55%, #DBEAFE 100%)`,
    shape1: "bg-[#1E3A8A]/[0.07]",
    shape2: "bg-[#1E40AF]/35",
    ribbon: "bg-[#3B82F6]/20",
    heading: "text-brand-navy",
    accent: "text-brand-dark",
    subtitle: "text-ash",
    cta: "bg-brass text-graphite-950 hover:bg-brass-dark",
    ctaSecondary:
      "border border-brand/40 bg-white/60 text-brand-dark hover:bg-white",
    dotActive: "bg-brand",
    dotIdle: "bg-brand/30 hover:bg-brand/60",
  },
};

// Site dark mode: the light slide's near-white band would glare against the
// dark site, so in dark mode it uses this deep-blue version instead  same
// design, dark background, light text. Dark slides keep their own band and
// text; only their button changes (see DARK_SITE_CTA). In light mode every
// slide renders exactly as before.
// In site dark mode every slide's button is this bright blue with white text,
// so it stays clearly readable on the dark bands.
const DARK_SITE_CTA = "bg-[#2563EB] text-white hover:bg-[#1D4ED8]";

const DARK_SITE_LIGHT = {
  band: (isRtl) =>
    `linear-gradient(to ${isRtl ? "left" : "right"}, #0B1220 0%, #152A4E 55%, #1E40AF 100%)`,
  shape1: "bg-[#FFFFFF]/[0.07]",
  shape2: "bg-[#93C5FD]/35",
  ribbon: "bg-[#60A5FA]/20",
  heading: "text-white",
  accent: "text-[#93C5FD]",
  subtitle: "text-white/85",
  cta: DARK_SITE_CTA,
  ctaSecondary:
    "border border-white/50 bg-white/10 text-white hover:bg-white/20",
  dotActive: "bg-white",
  dotIdle: "bg-white/40 hover:bg-white/70",
};

const resolveVariant = (slideVariant, isDarkSite) => {
  if (!isDarkSite) return VARIANTS[slideVariant];
  if (slideVariant === "light") return DARK_SITE_LIGHT;
  // Dark slides in dark mode: same band and text, but the bright blue button
  //   their usual button (bg-graphite-950) turns near-black on the dark band.
  return {
    ...VARIANTS[slideVariant],
    cta: DARK_SITE_CTA,
    ctaSecondary: DARK_SITE_LIGHT.ctaSecondary,
  };
};

// Bare arrows sit over photos too, so each glyph carries its own separation:
// a white halo (separates a dark arrow from a dark photo) plus a dark shadow
// (separates a white arrow from a bright photo). Same drop-shadow technique
// as the slide 1 picture below.
const ARROW_SHADOW =
  "drop-shadow(0 0 3px rgba(255, 255, 255, 0.85)) drop-shadow(0 2px 5px rgba(2, 6, 23, 0.55))";

// Slant only on tablet/desktop (md+): on phones the photo panel is unclipped.
// Same 18% slant as before on md+.
const photoClipClass = (isRtl) =>
  isRtl
    ? "md:[clip-path:polygon(0_0,82%_0,100%_100%,0_100%)]"
    : "md:[clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)]";

const shapeClip = (isRtl) =>
  isRtl
    ? "polygon(0 0, 82% 0, 100% 100%, 0 100%)"
    : "polygon(18% 0, 100% 0, 100% 100%, 0 100%)";

const stripeClip = (isRtl) =>
  isRtl
    ? "polygon(0 0, 55% 0, 100% 100%, 45% 100%)"
    : "polygon(45% 0, 100% 0, 55% 100%, 0 100%)";

const ribbonClip = (isRtl) =>
  isRtl
    ? "polygon(0 0, 55% 0, 100% 100%, 0 100%)"
    : "polygon(45% 0, 100% 0, 100% 100%, 0 100%)";

const slideImage = (slide) =>
  slide.photo === "hero" ? HERO_IMAGE : slide.photo;

// One step from a track position, forward (+1) or back (-1). If the
// track is sitting on a clone because the snap did not run (reduced
// motion has no transition, so no transitionend fires), resolve to the
// matching real slide first   the step always lands on a real panel,
// never past the end of the track.
const advancePos = (value, delta) => {
  const resolved =
    value === 0 ? SLIDE_COUNT : value === SLIDE_COUNT + 1 ? 1 : value;
  return resolved + delta;
};

export const HomeHeroSlider = () => {
  const { t, i18n } = useTranslation("home");
  // Track position: 1..5 show the real slides, 0 shows the clone of the
  // last slide and 6 the clone of the first. The visible slide is
  // derived from it, so the dots, arrows and autoplay always agree.
  const [pos, setPos] = useState(1);
  const [instant, setInstant] = useState(false);
  const [theme, setThemeState] = useState(getTheme);
  const [paused, setPaused] = useState(false);
  const [autoplayStarted, setAutoplayStarted] = useState(false);
  const touchStartX = useRef(null);

  const isRtl = i18n.dir() === "rtl";
  const isDarkSite = theme === THEMES.DARK;
  const active = (((pos - 1) % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;
  const activeVariant = resolveVariant(SLIDES[active].variant, isDarkSite);
  // Bare arrows need a color that reads on the slide behind them: white on
  // dark backgrounds, navy on the light slide (light mode only   in dark
  // mode every background is dark, so the arrows stay white).
  const arrowsOnDark = SLIDES[active].variant === "dark" || isDarkSite;
  const arrowColorClass = arrowsOnDark ? "text-white" : "text-brand-navy";

  const stepBy = (delta) => {
    setAutoplayStarted(true);
    setPos((value) => advancePos(value, delta));
  };

  // Dots jump straight to a slide.
  const goTo = (index) => {
    setAutoplayStarted(true);
    setPos(index + 1);
  };

  // A clone has finished sliding into view: snap back to the identical
  // real slide with the transition off, so the loop continues without
  // any visible jump. Only the track's own transform transition counts
  //   transitionend bubbles up from the pictures and buttons too.
  const handleTransitionEnd = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.propertyName !== "transform") return;
    if (pos === SLIDE_COUNT + 1) {
      setInstant(true);
      setPos(1);
    } else if (pos === 0) {
      setInstant(true);
      setPos(SLIDE_COUNT);
    }
  };

  // Re-enable the transition after the snap has painted, so the next
  // step animates again.
  useEffect(() => {
    if (!instant) return undefined;
    let secondFrame;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => setInstant(false));
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame !== undefined) window.cancelAnimationFrame(secondFrame);
    };
  }, [instant]);

  // Same pattern as ThemeToggle: re-read the site theme whenever the toggle
  // flips it, so the backgrounds follow the switch instantly.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const syncTheme = () => setThemeState(getTheme());
    syncTheme();
    window.addEventListener(THEME_EVENT, syncTheme);
    return () => window.removeEventListener(THEME_EVENT, syncTheme);
  }, []);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }

    if (paused || !autoplayStarted) return undefined;

    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setPos((value) => advancePos(value, 1));
    }, AUTOPLAY_MS);

    return () => window.clearInterval(id);
  }, [paused, autoplayStarted]);

  // Initial wait on first load (see INITIAL_DELAY_MS). Reduced-motion
  // users never get autoplay, exactly as before.
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }
    const id = window.setTimeout(
      () => setAutoplayStarted(true),
      INITIAL_DELAY_MS,
    );
    return () => window.clearTimeout(id);
  }, []);

  const handleTouchStart = (event) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event) => {
    const startX = touchStartX.current;
    touchStartX.current = null;

    if (startX === null) return;

    const endX = event.changedTouches[0]?.clientX;
    if (endX === undefined) return;

    const delta = endX - startX;
    if (Math.abs(delta) < 40) return;

    // Swipe left (finger moves left) shows the next slide, swipe right
    // the previous one   the same in every language, because the track
    // itself always moves the same way.
    stepBy(delta < 0 ? 1 : -1);
  };

  return (
    <section
      className="relative isolate h-[59svh] max-h-[480px] min-h-[430px] overflow-hidden bg-white md:h-[56svh] md:max-h-[520px] md:min-h-[440px]"
      style={{ backgroundColor: isDarkSite ? "#080F1E" : "#FFFFFF" }}
      aria-label={t("hero.eyebrow")}
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* The track is always laid out left-to-right (dir="ltr"), so the
          slide motion is always right-to-left in every language: the
          next slide enters from the right and the current one leaves
          to the left. Each panel below restores the page direction, so
          the words and pictures inside keep their own layout. */}
      <div
        dir="ltr"
        onTransitionEnd={handleTransitionEnd}
        className={`flex h-full will-change-transform motion-reduce:transition-none ${
          instant
            ? "transition-none"
            : "transition-transform duration-[1800ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        }`}
        style={{
          transform: `translateX(${-pos * 100}%)`,
        }}
      >
        {TRACK_SLIDES.map((slide, index) => {
          const isActive = !slide.clone && index - 1 === active;
          const variant = resolveVariant(slide.variant, isDarkSite);
          const isDarkBackground = slide.variant === "dark" || isDarkSite;
          const isHeroSlide = slide.photo === "hero";

          return (
            <div
              key={slide.key}
              dir={isRtl ? "rtl" : "ltr"}
              className="relative flex h-full w-full shrink-0 flex-col md:flex-row"
              role="group"
              aria-roledescription="slide"
              aria-label={t("slider.goToSlide", {
                number: ((index + SLIDE_COUNT - 1) % SLIDE_COUNT) + 1,
              })}
              aria-hidden={!isActive}
            >
              <div
                className="absolute inset-0"
                style={{ backgroundImage: variant.band(isRtl) }}
                aria-hidden="true"
              />

              {isDarkBackground && (
                <div
                  className="absolute inset-y-0 start-0 hidden w-[62%] md:block"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle, rgba(255,255,255,0.16) 1.3px, transparent 1.5px)",
                    backgroundSize: "20px 20px",
                    WebkitMaskImage: `linear-gradient(to ${isRtl ? "left" : "right"}, black 55%, transparent 95%)`,
                    maskImage: `linear-gradient(to ${isRtl ? "left" : "right"}, black 55%, transparent 95%)`,
                  }}
                  aria-hidden="true"
                />
              )}

              {/* Soft layered diagonal background */}
              <div
                className={`absolute inset-y-0 end-0 hidden w-[52%] md:block ${variant.shape1} drop-shadow-2xl`}
                style={{
                  clipPath: shapeClip(isRtl),
                  boxShadow: "inset 0 0 50px rgba(15, 23, 42, 0.08)",
                }}
                aria-hidden="true"
              />

              {/* Translucent diagonal glass accent */}
              <div
                className={`absolute inset-y-0 end-[28%] hidden w-[16%] md:block ${variant.ribbon} shadow-[-8px_0_24px_rgba(15,23,42,0.12)]`}
                style={{
                  clipPath: ribbonClip(isRtl),
                  backdropFilter: "blur(2px)",
                }}
                aria-hidden="true"
              />

              {/* Slim diagonal highlight */}
              <div
                className={`absolute inset-y-0 end-[32%] hidden w-3 md:block ${variant.shape2} shadow-[0_0_14px_rgba(30,64,175,0.18)]`}
                style={{ clipPath: stripeClip(isRtl) }}
                aria-hidden="true"
              />

              {/* Fine secondary accent */}
              <div
                className="absolute inset-y-0 end-[42%] hidden w-[2px] bg-white/65 shadow-[0_0_12px_rgba(255,255,255,0.35)] md:block"
                style={{ clipPath: stripeClip(isRtl) }}
                aria-hidden="true"
              />

              {/* Text content */}
              <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-start px-5 pb-1.5 pt-7 text-start sm:px-10 md:justify-center md:px-14 md:py-8 lg:px-16">
                <p
                  className={`mb-1.5 text-[9px] font-bold uppercase tracking-[0.18em] sm:text-[10px] md:mb-3 md:text-xs ${variant.accent}`}
                >
                  {t(slide.eyebrowKey)}
                </p>

                <h1
               className={`max-w-xl font-display text-[20px] font-bold leading-[1.9] sm:text-[22px] md:text-3xl lg:text-4xl ${variant.heading}`}
                >
                  {slide.titleBKey ? (
                    <>
                      {t(slide.titleAKey)}
                      <span className={`mt-0.5 block md:mt-1 ${variant.accent}`}>
                        {t(slide.titleBKey)}
                      </span>
                    </>
                  ) : (
                    t(slide.titleKey)
                  )}
                </h1>

                <p
                 className={`mt-2 max-w-lg text-[10.5px] leading-[2.3] sm:text-[11px] md:mt-4 md:text-sm md:leading-relaxed ${variant.subtitle}`}
                >
                  {t(slide.subtitleKey)}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2.5 md:mt-8 md:gap-3">
                  {slide.ctas.map((cta) => (
                    <Link
                      key={cta.to}
                      to={cta.to}
                      tabIndex={isActive ? undefined : -1}
                      className={`flex h-8 items-center rounded-lg px-4 text-[11px] font-semibold shadow-lg transition-colors sm:h-9 sm:px-5 md:h-10 md:px-6 md:text-xs ${
                        cta.secondary ? variant.ctaSecondary : variant.cta
                      }`}
                    >
                      {t(cta.labelKey)}
                    </Link>
                  ))}
                </div>
              </div>

              {/* Photo panel   slide 1 only: whole picture, best fit, floating 3D shadow. Other slides: the picture covers the whole panel on every device, so no dark-blue panel background shows at the edges; on phones the crop is biased per slide (see positionClass) so the subject stays in frame; on tablet/desktop they keep the slanted cover panel + vignette exactly as before. */}
              <div
                className={
                  isHeroSlide
                    ? "relative z-10 h-[200px] w-full shrink-0 overflow-hidden p-3 sm:h-[220px] md:h-full md:w-[48%] md:flex-none md:p-6"
                    : `relative z-10 h-[200px] w-full shrink-0 overflow-hidden bg-[#071128] shadow-[-18px_0_38px_rgba(15,23,42,0.35)] sm:h-[220px] md:h-full md:w-[48%] md:flex-none ${photoClipClass(isRtl)}`
                }
              >
                {/* Sophisticated atmospheric depth overlay matching reference image   non-hero slides only; skipped on slide 1 so the whole 3D picture stays fully visible. */}
                {!isHeroSlide && (
                  <div
                    className="absolute inset-0 z-10 pointer-events-none"
                    style={{
                      background: `
                      linear-gradient(${isRtl ? "90deg" : "270deg"}, rgba(7, 19, 48, 0.82) 0%, rgba(10, 30, 75, 0.3) 38%, rgba(6, 15, 38, 0.1) 70%, rgba(5, 12, 32, 0.5) 100%),
                      radial-gradient(circle at 75% 40%, transparent 35%, rgba(3, 9, 24, 0.6) 100%)
                    `,
                    }}
                    aria-hidden="true"
                  />
                )}

                {isHeroSlide ? (
                  <img
                    src={HERO_IMAGE}
                    alt=""
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-contain"
                    style={{
                      filter:
                        "drop-shadow(0 24px 28px rgba(2, 6, 23, 0.45)) drop-shadow(0 6px 12px rgba(2, 6, 23, 0.25))",
                    }}
                  />
                ) : (
                  <img
                    src={slideImage(slide)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = HERO_IMAGE;
                    }}
                    className={`h-full w-full object-cover ${slide.positionClass} transition-transform duration-1200 ease-out md:scale-[1.02]`}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Previous / next arrows   bare glyphs only: no background, border, or blur. */}
      <button
        type="button"
        aria-label={t("slider.prev")}
        onClick={() => stepBy(-1)}
        className="absolute start-3 top-1/2 z-25 hidden h-12 w-12 -translate-y-1/2 items-center justify-center bg-transparent transition-transform hover:scale-110 focus-visible:scale-110 active:scale-95 md:flex lg:start-4"
      >
        <ChevronLeftIcon
          className={`h-8 w-8 ${arrowColorClass} rtl:-scale-x-100`}
          strokeWidth={3}
          style={{ filter: ARROW_SHADOW }}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        aria-label={t("slider.next")}
        onClick={() => stepBy(1)}
        className="absolute end-3 top-1/2 z-25 hidden h-12 w-12 -translate-y-1/2 items-center justify-center bg-transparent transition-transform hover:scale-110 focus-visible:scale-110 active:scale-95 md:flex lg:end-4"
      >
        <ChevronRightIcon
          className={`h-8 w-8 ${arrowColorClass} rtl:-scale-x-100`}
          strokeWidth={3}
          style={{ filter: ARROW_SHADOW }}
          aria-hidden="true"
        />
      </button>

      {/* Dots */}
      <div className="absolute inset-x-0 bottom-5 z-25 flex justify-center sm:bottom-6 md:justify-start md:px-14 lg:px-16">
        <div className="flex items-center gap-2">
          {SLIDES.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={t("slider.goToSlide", { number: index + 1 })}
              aria-current={index === active}
              onClick={() => goTo(index)}
              className={
                "h-2.5 rounded-full transition-all duration-300 " +
                (index === active
                  ? `w-8 ${activeVariant.dotActive}`
                  : `w-2.5 ${activeVariant.dotIdle}`)
              }
            />
          ))}
        </div>
      </div>
    </section>
  );
};
