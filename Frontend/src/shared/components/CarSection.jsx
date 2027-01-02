import { Link } from "react-router-dom";
import { CarCard, CarCardGrid } from "./CarCard.jsx";
import { CarCardSkeleton } from "./Skeleton.jsx";
import { EmptyState } from "./EmptyState.jsx";
import { CarFrontIcon } from "./icons.jsx";
import { ErrorState } from "./ErrorState.jsx";
import clsx from "clsx";
import { useTranslation } from "react-i18next";

export const CarSection = ({
  title,
  eyebrow,
  viewAllTo,
  cars,
  loading,
  error,
  onRetry,
  skeletonCount = 4,
  dark = false,
  sponsored = false,
  containerClassName = "container-page",
  dense = false,
  eyebrowBelow = false,
  compactHeading = false,
  icon: Icon,
}) => {
  const { t } = useTranslation();
  return (
  <section className={clsx(dark ? "" : `${containerClassName} ${compactHeading ? "max-[639px]:px-3 py-8" : "py-12"} sm:py-16`)}>
    <div className={clsx(dark && containerClassName)}>
      <div className={clsx("flex items-end justify-between sm:mb-10", compactHeading ? "mb-5" : "mb-8")}>
        <div>
          {eyebrow && !eyebrowBelow && (
            <p className="section-eyebrow">{eyebrow}</p>
          )}
          <div className="flex items-center gap-2.5">
            {Icon && (
              <span
                className={clsx(
                  "flex shrink-0 items-center justify-center rounded-xl border border-brass/20 bg-brass/10 text-brass-dark",
                  compactHeading ? "h-7 w-7 rounded-lg" : "h-9 w-9",
                )}
              >
                <Icon className={compactHeading ? "h-4 w-4" : "h-[18px] w-[18px]"} />
              </span>
            )}
            <h2
              className={clsx(
                compactHeading
                  ? "font-display text-lg sm:text-2xl font-bold leading-tight"
                  : "font-display text-3xl sm:text-4xl font-bold leading-tight",
                dark ? "text-bone" : "text-section-light",
              )}
            >
              {title}
            </h2>
          </div>
          {eyebrow && eyebrowBelow && (
            <p className="section-eyebrow mt-2">{eyebrow}</p>
          )}
        </div>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className={clsx(
              "text-sm font-semibold transition-colors shrink-0 ms-4",
              dark
                ? "text-ash hover:text-brass"
                : "text-section-light-muted hover:text-brass",
            )}
          >
            {t("actions.viewAll")}{" "}
            <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
              →
            </span>
          </Link>
        )}
      </div>

      {error ? (
        <ErrorState onRetry={onRetry} />
      ) : loading ? (
        <CarCardGrid dense={dense}>
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <CarCardSkeleton key={i} premium />
          ))}
        </CarCardGrid>
      ) : cars?.length ? (
        <CarCardGrid dense={dense}>
          {cars.map((car) => (
            <CarCard key={car._id} car={car} premium sponsored={sponsored} />
          ))}
        </CarCardGrid>
      ) : (
        <EmptyState
          icon={<CarFrontIcon className="h-8 w-8" />}
          title={t("sections.noVehiclesAvailable")}
        />
      )}
    </div>
  </section>
  );
};
