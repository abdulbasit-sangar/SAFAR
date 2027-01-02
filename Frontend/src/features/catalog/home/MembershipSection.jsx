import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRightIcon,
  CheckIcon,
} from "../../../shared/components/icons.jsx";
import { useAuthModal } from "../../auth/shared/AuthModalContext.jsx";
import { useSellerAuth } from "../../../store/auth/AuthContext.jsx";

// Sell Your Car on Safar: create a seller account, verify it, then create
// a listing. No pricing is shown here. The file and export keep their old
// MembershipSection name so HomePage.jsx stays untouched.
//
// Theme-adaptive band artwork: the gradient is built from the site's own
// CSS variables, so it flips with the theme toggle, with no JavaScript
// theme listener. The gradient mirrors in RTL, like the slider. The only
// decoration on the band is the small halftone dots below.
const BAND = (isRtl) =>
  `linear-gradient(to ${isRtl ? "left" : "right"}, var(--color-graphite-900) 0%, var(--color-brand-soft) 50%, var(--color-graphite-900) 100%)`;

const STEP_KEYS = ["create", "verify", "listing"];
const TRUST_KEYS = ["reviewed", "buyers", "support"];

// **highlighted** words inside a translated string.
const renderHighlighted = (text) =>
  String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, index) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <span key={index} className="font-semibold text-bone">
          {part.slice(2, -2)}
        </span>
      ) : (
        part
      ),
    );

export const MembershipSection = () => {
  const { t, i18n } = useTranslation("home");
  const isRtl = i18n.dir() === "rtl";
  const { openAuth } = useAuthModal();
  const { isAuthenticated, isChecking } = useSellerAuth();

  const ctaClassName =
    "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brass px-5 text-[13px] font-bold text-white shadow-premium transition-colors hover:bg-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 sm:h-12 sm:px-7 sm:text-sm";

  return (
    <section
      aria-labelledby="sell-title"
      className="relative overflow-hidden border-y border-steel py-16 sm:py-24"
    >
      {/* Pale-blue band in light mode, deep-blue band in dark mode. */}
      <div
        className="absolute inset-0"
        style={{ backgroundImage: BAND(isRtl) }}
        aria-hidden="true"
      />

      {/* Fading halftone dots, tinted by the theme's brand blue. */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--color-brass) 1.3px, transparent 1.5px)",
          backgroundSize: "22px 22px",
          opacity: 0.18,
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, black 55%, transparent 92%)",
          maskImage:
            "linear-gradient(to bottom, black 0%, black 55%, transparent 92%)",
        }}
        aria-hidden="true"
      />

      <div className="container-page relative z-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brass-dark">
            {t("sell.eyebrow")}
          </p>
          <h2
            id="sell-title"
            className="mt-3 font-display text-2xl font-bold leading-tight text-bone sm:text-3xl lg:text-4xl"
          >
            {t("sell.title")}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-ash sm:text-base">
            {renderHighlighted(t("sell.subtitle"))}
          </p>
        </div>

        <ol className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-5 sm:mt-12 md:grid-cols-3">
          {STEP_KEYS.map((stepKey, index) => (
            <li
              key={stepKey}
              className="card-light flex h-full flex-col rounded-premium p-6 shadow-card transition-shadow duration-300 hover:shadow-card-hover"
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass font-display text-sm font-bold text-white shadow-premium"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <h3 className="mt-4 font-display text-lg font-bold text-card">
                {t(`sell.steps.${stepKey}.title`)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-card-muted">
                {t(`sell.steps.${stepKey}.description`)}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-10 text-center">
          {isChecking ? (
            <div
              className="mx-auto h-10 w-48 animate-pulse rounded-xl bg-brass/15 sm:h-12 sm:w-56"
              aria-hidden="true"
            />
          ) : isAuthenticated ? (
            <Link to="/seller/listings/create" className={ctaClassName}>
              {t("sell.ctaSignedIn")}
              <ArrowRightIcon className="h-4 w-4 text-white" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuth("signUp")}
                className={ctaClassName}
              >
                {t("sell.cta")}
                <ArrowRightIcon
                  className="h-4 w-4 text-white"
                  aria-hidden="true"
                />
              </button>
              <p className="mt-4 text-sm text-ash">
                {t("sell.signInPrompt")}{" "}
                <button
                  type="button"
                  onClick={() => openAuth("signIn")}
                  className="font-bold text-brass-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  {t("sell.signIn")}
                </button>
              </p>
            </>
          )}
        </div>

        <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
          {TRUST_KEYS.map((trustKey) => (
            <li
              key={trustKey}
              className="flex items-center gap-2 text-sm font-medium text-ash"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brass/10">
                <CheckIcon className="h-3 w-3" aria-hidden="true" />
              </span>
              {t(`sell.trust.${trustKey}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
