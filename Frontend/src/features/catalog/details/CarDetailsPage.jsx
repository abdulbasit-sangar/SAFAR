import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useOptionLabel } from "../../../i18n/optionLabels.js";
import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import { useCarOptions } from "../../../shared/hooks/useCarOptions.js";
import {
  fetchCarById,
  fetchSimilarCars,
} from "../../../services/cars/carsApi.js";
import { ImageGallery } from "./ImageGallery.jsx";
import { SpecsGrid } from "./SpecsGrid.jsx";
import { Badge } from "../../../shared/components/Badge.jsx";
import { CarSection } from "../../../shared/components/CarSection.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { Skeleton } from "../../../shared/components/Skeleton.jsx";
import { SellerCard } from "../../../shared/components/SellerCard.jsx";
import { FeaturesList } from "../../../shared/components/FeaturesList.jsx";
import { FavoriteButton } from "../../../shared/components/FavoriteButton.jsx";
import {
  carTitle,
  formatPrice,
  publicCarLocation,
} from "../../../shared/utils/format.js";
import { LOCATION_USA_AUCTION } from "../../../shared/constants/locations.js";
import { formatSaleTime } from "../../../shared/utils/saleTime.js";
import {
  EXPENSE_GROUPS,
  computeExpenseTotals,
} from "../../../shared/utils/expenseTotals.js";
import {
  MapPinIcon,
  ClipboardCheckIcon,
  CommentIcon,
  LayersIcon,
  CalendarIcon,
  BanknoteIcon,
  BoltIcon,
} from "../../../shared/components/icons.jsx";

export default function CarDetailsPage() {
  const { t } = useTranslation("catalog");
  const label = useOptionLabel();
  const { id } = useParams();

  const [activeInfoTab, setActiveInfoTab] = useState("specification");

  // A new car (e.g. via Similar Cars) must start back on Specification
  // otherwise a stale tab (auction/expenses) on a non-USA car renders an
  // empty panel, because those tabs do not exist for that car.
  useEffect(() => {
    setActiveInfoTab("specification");
  }, [id]);

  const carFetcher = useCallback(() => fetchCarById(id), [id]);
  const {
    data: car,
    error: carError,
    loading: carLoading,
    refetch,
  } = useAsyncData(carFetcher, [id]);

  const { options } = useCarOptions();

  const similarFetcher = useCallback(() => {
    if (!car) return Promise.resolve({ cars: [] });
    return fetchSimilarCars(id);
  }, [id, car]);

  const {
    data: similarData,
    error: similarError,
    loading: similarLoading,
    refetch: refetchSimilar,
  } = useAsyncData(similarFetcher, [id, !!car]);

  if (carLoading) {
    return (
      <div className="container-listing max-[639px]:px-3 pb-8 pt-2 sm:pb-14 sm:pt-2.5 lg:pt-[68px]">
        <Skeleton className="h-4 w-24 mb-6" />
        <div className="grid lg:grid-cols-2 gap-5 sm:gap-10">
          <Skeleton className="aspect-[16/10] w-full rounded-premium-lg" />
          <div className="space-y-4">
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (carError) {
    const isNotFound = carError.status === 404;

    return (
      <div className="container-listing pb-16 pt-[18px] sm:pt-[18px] lg:pt-[76px]">
        <ErrorState
          title={
            isNotFound
              ? t("details.notFoundTitle")
              : t("details.loadErrorTitle")
          }
          description={
            isNotFound ? t("details.notFoundDescription") : carError.message
          }
          onRetry={isNotFound ? undefined : refetch}
        />

        <div className="text-center">
          <Link
            to="/listings"
            className="text-brass-dark text-sm font-semibold"
          >
            <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
              ←
            </span>{" "}
            {t("details.back")}
          </Link>
        </div>
      </div>
    );
  }

  if (!car) return null;

  const location = publicCarLocation(car);
  const isUsa = car.province === LOCATION_USA_AUCTION;

  const expenseTotals = isUsa ? computeExpenseTotals(car.expenses ?? {}) : null;

  const saleTime = isUsa ? formatSaleTime(car.saleTime) : "";

  const hasFeatures = (car.features?.length ?? 0) > 0;
  const infoTabs = [
    {
      id: "specification",
      label: t("details.specification"),
      icon: ClipboardCheckIcon,
    },
    ...(hasFeatures
      ? [
          {
            id: "features",
            label: t("features.title", { ns: "common" }),
            icon: BoltIcon,
          },
        ]
      : []),
    ...(isUsa
      ? [
          {
            id: "auction",
            label: t("details.auctionTitle"),
            icon: CalendarIcon,
          },
          {
            id: "expenses",
            label: t("details.expensesTitle"),
            icon: BanknoteIcon,
          },
        ]
      : []),
  ];

  return (
    <div>
      <div className="container-listing max-[639px]:px-3 pb-6 pt-2 sm:pb-10 sm:pt-2.5 lg:pt-[68px]">
        <div className="grid min-w-0 lg:grid-cols-2 gap-5 sm:gap-10 lg:gap-14 items-start">
          {/* LEFT COLUMN */}
          <div className="min-w-0">
            {/* No Cars/back button here: the clean top bar carries
                only the back arrow on detail pages. */}
            <div className="flex items-center justify-end mb-2 sm:mb-3">
              <FavoriteButton carId={car._id} className="shadow-lg" />
            </div>

            <div className="relative">
              <ImageGallery images={car.images} title={carTitle(car)} />
            </div>

            {/* COMBINED VEHICLE INFORMATION TABS */}
            <div className="mt-5 sm:mt-8 glass-panel rounded-premium-lg overflow-hidden">
              {/* TAB BUTTONS */}
              <div
                className="flex border-b border-card overflow-x-auto"
                role="tablist"
                aria-label={t("details.specification")}
              >
                {infoTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeInfoTab === tab.id;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={`car-info-tab-${tab.id}`}
                      aria-selected={isActive}
                      aria-controls={`car-info-panel-${tab.id}`}
                      onClick={() => setActiveInfoTab(tab.id)}
                      className={`
                        flex-1 min-w-0 flex h-11 flex-row
                        items-center justify-center gap-1.5 sm:gap-2
                        px-2 sm:px-4 text-xs sm:text-sm
                        font-semibold whitespace-nowrap
                        border-b-2 transition-colors duration-200
                        ${
                          isActive
                            ? "border-brass text-brass-dark bg-brass/5"
                            : "border-transparent text-ash hover:text-bone hover:bg-white/5"
                        }
                      `}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB CONTENT */}
              <div className="p-4 sm:p-6">
                {/* SPECIFICATION */}
                {activeInfoTab === "specification" && (
                  <div
                    id="car-info-panel-specification"
                    role="tabpanel"
                    aria-labelledby="car-info-tab-specification"
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5 mb-4 sm:mb-5">
                      <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg sm:rounded-xl border border-brass/20 bg-brass/10 text-brass-dark">
                        <ClipboardCheckIcon className="h-[18px] w-[18px]" />
                      </span>

                      <h2 className="font-display text-base sm:text-lg font-semibold text-bone">
                        {t("details.specification")}
                      </h2>
                    </div>

                    <SpecsGrid car={car} />
                  </div>
                )}

                {/* FEATURES */}
                {activeInfoTab === "features" && hasFeatures && (
                  <div
                    id="car-info-panel-features"
                    role="tabpanel"
                    aria-labelledby="car-info-tab-features"
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5 mb-4 sm:mb-5">
                      <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg sm:rounded-xl border border-brass/20 bg-brass/10 text-brass-dark">
                        <BoltIcon className="h-[18px] w-[18px]" />
                      </span>
                      <h2 className="font-display text-base sm:text-lg font-semibold text-bone">
                        {t("features.title", { ns: "common" })}
                      </h2>
                    </div>
                    <FeaturesList
                      embedded
                      featureGroups={options?.featureGroups}
                      selectedFeatures={car.features}
                    />
                  </div>
                )}

                {/* AUCTION INFORMATION */}
                {isUsa && activeInfoTab === "auction" && (
                  <div
                    id="car-info-panel-auction"
                    role="tabpanel"
                    aria-labelledby="car-info-tab-auction"
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5 mb-4 sm:mb-5">
                      <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg sm:rounded-xl border border-brass/20 bg-brass/10 text-brass-dark">
                        <CalendarIcon className="h-[18px] w-[18px]" />
                      </span>

                      <h2 className="font-display text-base sm:text-lg font-semibold text-bone">
                        {t("details.auctionTitle")}
                      </h2>
                    </div>

                    <dl className="space-y-4 text-sm">
                      {saleTime && (
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="text-ash">
                            {t("details.auctionSaleTime")}
                          </dt>
                          <dd className="font-medium text-bone" dir="ltr">
                            {saleTime}
                          </dd>
                        </div>
                      )}

                      {car.lotNumber && (
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="text-ash">
                            {t("details.auctionLotNumber")}
                          </dt>
                          <dd className="font-medium text-bone">
                            {car.lotNumber}
                          </dd>
                        </div>
                      )}

                      {car.address && (
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="text-ash">{t("details.address")}</dt>
                          <dd className="font-medium text-bone text-right">
                            {car.address}
                          </dd>
                        </div>
                      )}

                      {car.titleType && (
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="text-ash">{t("details.titleType")}</dt>
                          <dd className="font-medium text-bone">
                            {label("titleType", car.titleType)}
                          </dd>
                        </div>
                      )}

                      {car.directLink && (
                        <div className="pt-2">
                          <a
                            href={car.directLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-brass-dark hover:underline"
                          >
                            {t("details.viewOriginalAuction")}
                          </a>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {/* ESTIMATED EXPENSES */}
                {isUsa && activeInfoTab === "expenses" && (
                  <div
                    id="car-info-panel-expenses"
                    role="tabpanel"
                    aria-labelledby="car-info-tab-expenses"
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5 mb-4 sm:mb-5">
                      <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg sm:rounded-xl border border-brass/20 bg-brass/10 text-brass-dark">
                        <BanknoteIcon className="h-[18px] w-[18px]" />
                      </span>

                      <h2 className="font-display text-base sm:text-lg font-semibold text-bone">
                        {t("details.expensesTitle")}
                      </h2>
                    </div>

                    <div className="space-y-5">
                      {Object.entries(EXPENSE_GROUPS).map(([group, fields]) => {
                        const lines = fields
                          .map((field) => ({
                            field,
                            amount: Number(car.expenses?.[group]?.[field]) || 0,
                          }))
                          .filter((line) => line.amount > 0);

                        if (lines.length === 0) return null;

                        const groupTotal = lines.reduce(
                          (sum, line) => sum + line.amount,
                          0,
                        );

                        return (
                          <div key={group} className="space-y-2">
                            <div className="flex items-baseline justify-between gap-3 border-b border-card pb-2">
                              <h3 className="text-sm font-semibold text-bone">
                                {t(`create.expenseGroups.${group}`, {
                                  ns: "admin",
                                })}
                              </h3>

                              <span className="font-mono text-sm font-semibold text-brass-dark">
                                {formatPrice(groupTotal, "USD")}
                              </span>
                            </div>

                            {lines.map(({ field, amount }) => (
                              <div
                                key={field}
                                className="flex items-baseline justify-between gap-3 text-sm"
                              >
                                <span className="text-ash">
                                  {t(`create.expenseFields.${field}`, {
                                    ns: "admin",
                                  })}
                                </span>

                                <span className="font-mono font-medium text-bone">
                                  {formatPrice(amount, "USD")}
                                </span>
                              </div>
                            ))}
                          </div>
                        );
                      })}

                      {car.expenses?.expenseNotes && (
                        <p className="text-sm leading-relaxed text-ash whitespace-pre-line">
                          {car.expenses.expenseNotes}
                        </p>
                      )}

                      <div className="flex items-baseline justify-between gap-3 border-t border-card pt-3">
                        <span className="font-display text-base font-semibold text-bone">
                          {t("details.expensesTotal")}
                        </span>

                        <span className="font-mono text-base font-semibold text-brass-dark">
                          {formatPrice(expenseTotals.totalEstimatedCost, "USD")}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2 sm:mb-3">
              {car.isSold && (
                <Badge variant="danger">
                  {t("sold.label", { ns: "common" })}
                </Badge>
              )}

              {car.featured && (
                <Badge variant="brass">{t("details.featured")}</Badge>
              )}
            </div>

            <h1 className="font-display text-lg sm:text-2xl font-semibold text-bone leading-snug break-words">
              {carTitle(car)}
            </h1>

            {location && (
              <p className="flex items-center gap-1.5 text-ash text-[13px] sm:text-sm mt-1.5 sm:mt-2">
                <MapPinIcon className="w-4 h-4" />
                {location}
              </p>
            )}

            <div className="mt-3 sm:mt-4 glass-panel rounded-premium-lg px-4 py-3 sm:px-5 sm:py-4">
              <p className="font-mono text-xl sm:text-3xl text-brass-dark font-semibold">
                {isUsa
                  ? formatPrice(expenseTotals.totalEstimatedCost, "USD")
                  : formatPrice(car.price, car.currency)}
              </p>

              {isUsa && (
                <p className="mt-1 text-sm text-ash">
                  {t("details.estimatedTotal")}
                </p>
              )}
            </div>

            {car.description && (
              <div className="mt-5 sm:mt-8 glass-panel rounded-premium-lg p-4 sm:p-6">
                <div className="flex items-center gap-2 sm:gap-2.5 mb-3 sm:mb-4">
                  <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg sm:rounded-xl border border-brass/20 bg-brass/10 text-brass-dark">
                    <CommentIcon className="h-[18px] w-[18px]" />
                  </span>

                  <h2 className="font-display text-base sm:text-lg font-semibold text-bone">
                    {t("details.description")}
                  </h2>
                </div>

                <p className="text-ash text-[13px] sm:text-sm leading-relaxed whitespace-pre-line break-words">
                  {car.description}
                </p>
              </div>
            )}

            {!isUsa && <SellerCard car={car} />}
          </div>
        </div>
      </div>

      {/* SIMILAR CARS */}
      {similarData?.cars?.length > 0 && (
        <div className="border-t border-card bg-white">
          <CarSection
            containerClassName="container-listing"
            dense
            compactHeading
            eyebrowBelow
            icon={LayersIcon}
            eyebrow={t("details.similarEyebrow")}
            title={t("details.similarTitle")}
            cars={similarData.cars}
            loading={similarLoading}
            error={similarError}
            onRetry={refetchSimilar}
            emptyMessage={t("details.similarEmpty")}
          />
        </div>
      )}
    </div>
  );
}
