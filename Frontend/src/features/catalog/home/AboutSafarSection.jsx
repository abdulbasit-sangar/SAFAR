
import { useTranslation } from "react-i18next";
import {
  ShieldIcon,
  ClipboardCheckIcon,
  ShippingIcon,
  HeadsetIcon,
} from "../../../shared/components/icons.jsx";

// Individual image positioning can be adjusted if necessary.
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
    position: "center",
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

// Professional image card.
const PictureCard = ({ item }) => {
  const { t, i18n } = useTranslation("home");
  const Icon = item.icon;
  const isRtl = i18n.dir() === "rtl";

  return (
    <article
      className="
        group relative isolate overflow-hidden
        rounded-premium
        border border-white/10
        bg-[#172033]
        shadow-card
        transition-all duration-300
        hover:-translate-y-1
        hover:border-blue-400/40
        hover:shadow-lift
      "
    >
      {/* Image */}
      <div className="relative h-36 overflow-hidden sm:h-40 lg:h-36 xl:h-40">
        <img
          src={item.image}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="
            absolute inset-0
            h-full w-full
            object-cover
            transition-transform duration-700
            group-hover:scale-105
          "
          style={{
            objectPosition: item.position,
          }}
        />

{/* Subtle darkness from the left side */}
<div
  className={`
    absolute inset-0 pointer-events-none
    ${
      isRtl
        ? "bg-gradient-to-l from-black/55 via-black/15 to-transparent"
        : "bg-gradient-to-r from-black/55 via-black/15 to-transparent"
    }
  `}
  aria-hidden="true"
/>

        {/* Content */}
        <div className="absolute inset-0 z-10 flex items-center px-4 sm:px-5">
          <div className="flex max-w-[85%] items-center gap-3">
            <span
              className="
                flex h-9 w-9 shrink-0 items-center justify-center
                rounded-xl
                border border-white/20
                bg-blue-600/90
                text-white
                shadow-lg
                transition-transform duration-300
                group-hover:scale-110
              "
            >
             <Icon
  className="h-4 w-4 !text-white"
  aria-hidden="true"
/>
            </span>

            <h4
              className="
                font-display
                text-sm font-bold
                leading-snug
                text-white
                drop-shadow-md
                sm:text-base
              "
            >
              {t(`why.items.${item.key}.title`)}
            </h4>
          </div>
        </div>
      </div>
    </article>
  );
};

export const AboutSafarSection = () => {
  const { t } = useTranslation("home");

  return (
    <section className="relative overflow-hidden bg-graphite-900 py-16 sm:py-20 lg:py-24">

      {/* Subtle decorative background */}
      <div
        className="
          pointer-events-none absolute
          -right-40 -top-40
          h-96 w-96 rounded-full
          bg-blue-500/10 blur-3xl
        "
        aria-hidden="true"
      />

      <div className="container-listing relative z-10">

        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[0.95fr_1.25fr] lg:items-center lg:gap-16">

          {/* About Safar */}
          <div className="text-start">

            {/* Small section label */}
            <div
              className="
                mb-4 inline-flex items-center gap-2
                rounded-full
                border border-blue-400/20
                bg-blue-500/10
                px-3 py-1.5
                text-xs font-semibold
                tracking-wide
                text-blue-300
              "
            >
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              {t("whatIs.eyebrow", {
                defaultValue: "DISCOVER SAFAR",
              })}
            </div>

            <h2
              className="
                font-display
                text-2xl font-bold
                leading-tight
                text-bone
                sm:text-3xl
                lg:text-4xl
              "
            >
              {t("whatIs.title")}
            </h2>

            <div className="mt-5 h-1 w-14 rounded-full bg-blue-500" />

            <p className="mt-5 text-base leading-relaxed text-bone sm:text-lg">
              {renderHighlighted(t("whatIs.p1"))}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-ash sm:text-base">
              {renderHighlighted(t("whatIs.p2"))}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-ash sm:text-base">
              {renderHighlighted(t("whatIs.p3"))}
            </p>

            {/* Brand statement */}
            <div
              className="
                mt-7 flex items-center gap-3
                border-s-2 border-blue-500
                ps-4
              "
            >
              <div>
                <p className="text-sm font-semibold text-bone">
                  SAFAR
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ash">
                  {t("whatIs.brandStatement", {
                    defaultValue:
                      "Find your next vehicle with greater confidence.",
                  })}
                </p>
              </div>
            </div>
          </div>

          {/* Why choose Safar */}
          <div>

            <div className="mb-5">
              <h3
                className="
                  font-display
                  text-xl font-bold
                  text-bone
                  sm:text-2xl
                "
              >
                {t("why.title")}
              </h3>

              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ash sm:text-base">
                {t("why.subtitle")}
              </p>
            </div>

            {/* Four responsive image cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {WHY_CHOOSE.map((item) => (
                <PictureCard
                  key={item.key}
                  item={item}
                />
              ))}
            </div>

          </div>
        </div>
      </div>
    </section>
  );
};
