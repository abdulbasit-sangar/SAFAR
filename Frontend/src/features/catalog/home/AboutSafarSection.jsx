import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRightIcon,
  CheckIcon,
  ShieldIcon,
  ClipboardCheckIcon,
  ShippingIcon,
  HeadsetIcon,
} from "../../../shared/components/icons.jsx";

// Picture wiring: verified Pic4, inspection Pic5, import Pic6,
// support Pic7. Individual image positioning can be adjusted if necessary.
const WHY_CHOOSE = [
  {
    key: "verified",
    icon: ShieldIcon,
    image: "/Images/Pic4.jpg",
    position: "center",
  },
  {
    key: "inspection",
    icon: ClipboardCheckIcon,
    image: "/Images/Pic5.jpg",
    position: "50% 58%",
  },
  {
    key: "import",
    icon: ShippingIcon,
    image: "/Images/Pic6.jpg",
    position: "center",
  },
  {
    key: "support",
    icon: HeadsetIcon,
    image: "/Images/Pic7.jpg",
    position: "center",
  },
];

const CHECKLIST_KEYS = ["c1", "c2", "c3"];

// **highlighted** words inside a translated string.
const renderHighlighted = (text) =>
  String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, index) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <span key={index} className="why-highlight font-semibold">
          {part.slice(2, -2)}
        </span>
      ) : (
        part
      ),
    );

// Photo-header card: picture, icon, title and one description sentence.
const PictureCard = ({ item }) => {
  const { t } = useTranslation("home");
  const Icon = item.icon;

  return (
    <article className="card-light flex h-full flex-col overflow-hidden rounded-premium shadow-card transition-shadow duration-300 hover:shadow-card-hover">
      <div className="relative h-28 shrink-0 overflow-hidden sm:h-32">
        <img
          src={item.image}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: item.position }}
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent"
          aria-hidden="true"
        />
        <span className="absolute bottom-3 start-3 flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-blue-600/90 text-white shadow-lg">
          <Icon className="h-4 w-4 !text-white" aria-hidden="true" />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h4 className="font-display text-base font-bold leading-snug text-card">
          {t(`why.items.${item.key}.title`)}
        </h4>
        <p className="mt-1.5 text-sm leading-relaxed text-card-muted">
          {t(`why.items.${item.key}.description`)}
        </p>
      </div>
    </article>
  );
};

export const AboutSafarSection = () => {
  const { t } = useTranslation("home");

  return (
    <section
      aria-labelledby="about-safar-title"
      className="relative overflow-hidden bg-graphite-900 py-16 sm:py-20 lg:py-24"
    >
      {/* Subtle decorative background */}
      <div
        className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="container-listing relative z-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[0.95fr_1.25fr] lg:items-center lg:gap-16">
          {/* About Safar */}
          <div className="text-start">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brass/25 bg-brass/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-brass-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-brass" aria-hidden="true" />
              {t("whatIs.eyebrow")}
            </div>

            <h2
              id="about-safar-title"
              className="font-display text-2xl font-bold leading-tight text-bone sm:text-3xl lg:text-4xl"
            >
              {t("whatIs.title")}
            </h2>

            <div className="mt-5 h-1 w-14 rounded-full bg-brass" aria-hidden="true" />

            <p className="mt-5 text-base leading-relaxed text-bone sm:text-lg">
              {renderHighlighted(t("whatIs.p1"))}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-ash sm:text-base">
              {renderHighlighted(t("whatIs.p2"))}
            </p>

            <ul className="mt-6 grid gap-3">
              {CHECKLIST_KEYS.map((checkKey) => (
                <li
                  key={checkKey}
                  className="flex items-start gap-3 text-sm font-medium text-bone sm:text-base"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brass/10">
                    <CheckIcon className="h-3 w-3" aria-hidden="true" />
                  </span>
                  {t(`whatIs.checklist.${checkKey}`)}
                </li>
              ))}
            </ul>

            <Link
              to="/listings"
              className="mt-8 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brass px-7 text-sm font-bold text-white shadow-premium transition-colors hover:bg-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2"
            >
              {t("whatIs.cta")}
              <ArrowRightIcon className="h-4 w-4 text-white" aria-hidden="true" />
            </Link>
          </div>

          {/* Why choose Safar */}
          <div>
            <div className="mb-5">
              <h3 className="font-display text-xl font-bold text-bone sm:text-2xl">
                {t("why.title")}
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ash sm:text-base">
                {t("why.subtitle")}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {WHY_CHOOSE.map((item) => (
                <PictureCard key={item.key} item={item} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
