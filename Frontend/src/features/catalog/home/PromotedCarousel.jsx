import { useTranslation } from "react-i18next";
import {
  CarCard,
  CarCardRow,
} from "../../../shared/components/CarCard.jsx";
import { CarCardSkeleton } from "../../../shared/components/Skeleton.jsx";
import { EmptyState } from "../../../shared/components/EmptyState.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { CarSilhouetteIcon } from "../../../shared/components/icons.jsx";

// Promoted (featured) vehicles in the existing CarCardRow: swipe on phones,
// drag with the mouse, and left/right arrow buttons on tablets and desktops.
// The row already handles RTL direction, edge states and reduced motion.
// Cards are the same compact card as the All Cars page.
export const PromotedCarousel = ({ cars, loading, error, onRetry }) => {
  const { t } = useTranslation("home");

  return (
    <section
      id="promoted"
      className="scroll-mt-20 bg-section-light py-14 sm:py-20"
    >
      <div className="container-listing">
        <h2 className="mb-6 font-display text-xl font-bold leading-tight text-section-light sm:mb-8 sm:text-2xl">
          {t("promoted.title")}
        </h2>

        {error ? (
          <ErrorState onRetry={onRetry} />
        ) : loading ? (
          <div
            className="flex gap-3 overflow-hidden sm:gap-4"
            aria-hidden="true"
          >
            {[0, 1, 2, 3].map((index) => (
            <div
  key={index}
  className="w-[250px] shrink-0 sm:w-[270px] lg:w-[290px]"
>
                <CarCardSkeleton />
              </div>
            ))}
          </div>
        ) : cars?.length ? (
        <CarCardRow label={t("promoted.title")}>
            {cars.map((car) => (
              <CarCard key={car._id} car={car} premium variant="compact" />
            ))}
          </CarCardRow>
        ) : (
          <EmptyState
            icon={<CarSilhouetteIcon className="w-14 h-9" />}
            title={t("promoted.emptyTitle")}
            description={t("promoted.emptyMessage")}
          />
        )}
      </div>
    </section>
  );
};
