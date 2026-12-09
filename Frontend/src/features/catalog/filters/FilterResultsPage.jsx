import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { optionKey, useOptionLabel } from "../../../i18n/optionLabels.js";
import { FilterPanel, emptyFilters } from "./FilterPanel.jsx";
import { FilterSheet } from "./FilterSheet.jsx";
import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import {
  fetchFeaturedCars,
  filterCars,
  SORT_OPTIONS,
} from "../../../services/cars/carsApi.js";
import {
  CarCard,
  CarCardGrid,
  CarCardRow,
} from "../../../shared/components/CarCard.jsx";
import { UsaAuctionRow } from "../../../shared/components/UsaAuctionRow.jsx";
import {
  LOCATION_AFGHANISTAN,
  LOCATION_DUBAI,
  LOCATION_ON_THE_WAY,
  LOCATION_USA_AUCTION,
} from "../../../shared/constants/locations.js";
import { Skeleton } from "../../../shared/components/Skeleton.jsx";
import { EmptyState } from "../../../shared/components/EmptyState.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { InfiniteScrollFooter } from "../../../shared/components/InfiniteScrollFooter.jsx";
import { useInfiniteCars } from "../../../shared/hooks/useInfiniteCars.js";
import { useCarOptions } from "../../../shared/hooks/useCarOptions.js";
import { SearchableSelect } from "../../../shared/components/SearchableSelect.jsx";
import {
  CarFrontIcon,
  FilterIcon,
  ChevronDownIcon,
  CloseIcon,
  SearchIcon,
} from "../../../shared/components/icons.jsx";

const LIMIT = 12;
const SPONSORED_LIMIT = 20;

const CompactCardSkeleton = () => (
  <div className="overflow-hidden rounded-xl border border-card bg-card shadow-card">
    <Skeleton className="aspect-[16/10] w-full rounded-none" />
    <div className="space-y-2.5 p-3.5 sm:p-4">
      <Skeleton className="h-5 w-2/5" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  </div>
);

const sameLocation = (a, b) =>
  String(a || "").trim().toLowerCase() ===
  String(b || "").trim().toLowerCase();

// Only the requested filter fields are applied through the filter panel.
const FILTER_KEYS = [
  "brand",
  "model",
  "province",
  "color",
  "minYear",
  "maxYear",
  "sort",
];

const paramsToFilters = (searchParams) => {
  const result = { ...emptyFilters() };

  FILTER_KEYS.forEach((key) => {
    const value = searchParams.get(key);
    if (value) result[key] = value;
  });

  return result;
};

const DIRECT_LABEL_KEYS = [
  "brand",
  "model",
  "province",
  "color",
];

// Whole sentences per case (not "prefix + fragment") so each language can
// order the words naturally. Keys live in catalog.json under chips.*
const RANGE_KEY_GROUPS = [{ minKey: "minYear", maxKey: "maxYear", chip: "year" }];

const rangeChipLabel = (t, chip, min, max) => {
  if (min && max) {
    return min === max
      ? t(`chips.${chip}`, { [chip]: min })
      : t(`chips.${chip}Range`, { min, max });
  }

  return min
    ? t(`chips.${chip}From`, { min })
    : t(`chips.${chip}UpTo`, { max });
};

const buildActiveChips = (filters, t, label) => {
  const chips = [];

  DIRECT_LABEL_KEYS.forEach((key) => {
    if (filters[key]) {
      chips.push({
        id: key,
        // Only the province is a fixed backend value with a translation;
        // brand/model/color stay as selected or typed.
        label: key === "province" ? label("province", filters[key]) : filters[key],
        keys: [key],
      });
    }
  });

  RANGE_KEY_GROUPS.forEach(({ minKey, maxKey, chip }) => {
    const min = filters[minKey];
    const max = filters[maxKey];

    if (min || max) {
      chips.push({
        id: minKey,
        label: rangeChipLabel(t, chip, min, max),
        keys: [minKey, maxKey],
      });
    }
  });

  return chips;
};

export default function FilterResultsPage({
  fixedProvince = "",
  fixedTitle = "",
  defaultSort = "newest",
}) {
  const { t } = useTranslation("catalog");
  const label = useOptionLabel();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  const sort = searchParams.get("sort") || defaultSort;

  // Inline category filters (Brand / Model / Year, category pages only).
  // Picked values wait in `pendingFilters` until Search is clicked, so the
  // fields keep showing what the user chose. The applied values live in the
  // URL (?brand=&model=&minYear=&maxYear=), exactly like the All Cars
  // filters, so sort changes, refreshes and shared links keep them. The
  // single Year is stored as minYear == maxYear, which the backend reads
  // as one exact year ($gte and $lte the same value).
  const [pendingFilters, setPendingFilters] = useState(() => ({
    brand: searchParams.get("brand") || "",
    model: searchParams.get("model") || "",
    year: searchParams.get("minYear") || "",
  }));
  const justAppliedRef = useRef(false);

  // A back/forward navigation that changes the applied brand/model/year
  // re-syncs the fields. A sort change does not touch this key, so
  // unsearched picks survive changing the sort.
  const appliedKey = JSON.stringify([
    searchParams.get("brand") || "",
    searchParams.get("model") || "",
    searchParams.get("minYear") || "",
  ]);
  useEffect(() => {
    if (justAppliedRef.current) {
      justAppliedRef.current = false;
      return;
    }
    setPendingFilters({
      brand: searchParams.get("brand") || "",
      model: searchParams.get("model") || "",
      year: searchParams.get("minYear") || "",
    });
    // `appliedKey` is the only dependency that matters here; a searchParams
    // change for sort alone must not reset the fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedKey]);

  // Same centralized options as the FilterPanel (GET /api/cars/options,
  // cached/deduped) — brands, models per brand, years. No hardcoded lists.
  const {
    options: carOptions,
    loading: carOptionsLoading,
    error: carOptionsError,
  } = useCarOptions();
  const brandOptions = (carOptions?.brands ?? []).map((brand) => ({
    value: brand,
    label: brand,
  }));
  const modelOptions = (
    carOptions?.modelsByBrand?.[pendingFilters.brand] ?? []
  ).map((model) => ({ value: model, label: model }));
  const yearOptions = (carOptions?.years ?? []).map((year) => ({
    value: String(year),
    label: String(year),
  }));

  const updatePendingBrand = (brand) =>
    setPendingFilters((previous) => ({ ...previous, brand, model: "" }));

  const applyCategoryFilters = (values) => {
    const params = new URLSearchParams(searchParams);
    if (values.brand) params.set("brand", values.brand);
    else params.delete("brand");
    if (values.model) params.set("model", values.model);
    else params.delete("model");
    if (values.year) {
      params.set("minYear", values.year);
      params.set("maxYear", values.year);
    } else {
      params.delete("minYear");
      params.delete("maxYear");
    }
    params.delete("page");
    justAppliedRef.current = true;
    setSearchParams(params);
    window.scrollTo({ top: 0 });
  };

  const handleCategorySearch = () => applyCategoryFilters(pendingFilters);

  // The × in a field removes that filter at once: clear the field (and the
  // model when the brand goes — a model belongs to its brand), then search
  // with the rest, so the fields always show exactly what the list is
  // filtered by afterwards.
  const clearCategoryField = (key) => {
    const cleared = { ...pendingFilters, [key]: "" };
    if (key === "brand") cleared.model = "";
    setPendingFilters(cleared);
    applyCategoryFilters(cleared);
  };

  const filters = useMemo(
    () =>
      fixedProvince
        ? {
            ...emptyFilters(),
            province: fixedProvince,
            brand: searchParams.get("brand") || "",
            model: searchParams.get("model") || "",
            minYear: searchParams.get("minYear") || "",
            maxYear: searchParams.get("maxYear") || "",
            sort,
          }
        : paramsToFilters(searchParams),
    [fixedProvince, searchParams, sort],
  );

  const activeCount = fixedProvince
    ? 0
    : FILTER_KEYS.filter(
        (key) => key !== "sort" && filters[key],
      ).length;

  const activeChips = useMemo(
    () => (fixedProvince ? [] : buildActiveChips(filters, t, label)),
    [filters, fixedProvince, t, label],
  );

  // The router still passes an English fixedTitle; the shown title is looked
  // up by the category value and falls back to that English title.
  const categoryTitle = fixedProvince
    ? t(`categories.${optionKey(fixedProvince)}`, { defaultValue: fixedTitle })
    : "";

  // One banner per category page: same size, layout and overlay everywhere,
  // only the photo and the subtitle change. The photos are the site's own
  // Frontend/public/Images files, so this patch stays text-only and the
  // images load exactly like the hero and About photos already do.
  const CATEGORY_BANNERS = {
    afghanistan: "/Images/Pic4.jpg",
    dubai: "/Images/Slide2.jpg",
    from_america_to_herat: "/Images/Pic5.jpg",
    from_dubai_to_herat: "/Images/Pic6.jpg",
    usa_auction_cars: "/Images/Slide3.jpg",
  };
  const categoryKey = fixedProvince ? optionKey(fixedProvince) : "";
  const categoryBanner = CATEGORY_BANNERS[categoryKey] || "/Images/Pic4.jpg";
  const categorySubtitle = fixedProvince
    ? t(`categoryDescriptions.${categoryKey}`, { defaultValue: "" })
    : "";

  const showSponsored = activeCount === 0;

  // The USA page lists big rows instead of the card grid; every other
  // page keeps the grid exactly as today.
  const isUsaPage = fixedProvince === LOCATION_USA_AUCTION;

  // Query identity: any change of filters, sort or category starts a fresh
  // list. Legacy ?page= links are ignored — the list is one continuous scroll.
  const queryKey = useMemo(
    () => JSON.stringify([fixedProvince, filters]),
    [fixedProvince, filters],
  );

  const fetchBatch = useCallback(
    (page) =>
      filterCars({
        ...filters,
        ...(fixedProvince && { includeFeatured: true }),
        page,
        limit: LIMIT,
      }),
    // `queryKey` captures filters + fixedProvince.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryKey],
  );

  const {
    cars: listedCars,
    hasMore,
    initialLoading: loading,
    initialError: error,
    loadingMore,
    loadMoreError,
    sentinelRef,
    retryInitial: refetch,
    retryLoadMore,
  } = useInfiniteCars(fetchBatch, queryKey);

  const fetchSponsored = useCallback(
    () =>
      showSponsored
        ? fetchFeaturedCars(SPONSORED_LIMIT, fixedProvince)
        : Promise.resolve({ cars: [] }),
    [showSponsored, fixedProvince],
  );
  const { data: sponsoredData } = useAsyncData(fetchSponsored, [showSponsored]);

  const applyFilters = (values) => {
    const params = new URLSearchParams();

    FILTER_KEYS.forEach((key) => {
      if (values[key]) {
        params.set(key, values[key]);
      }
    });

    setSearchParams(params);
    setMobilePanelOpen(false);
    window.scrollTo({ top: 0 });
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams());
    setMobilePanelOpen(false);
    window.scrollTo({ top: 0 });
  };

  const removeChip = (keys) => {
    const params = new URLSearchParams(searchParams);

    keys.forEach((key) => params.delete(key));
    params.delete("page");

    setSearchParams(params);
    window.scrollTo({ top: 0 });
  };

  const handleSortChange = (value) => {
    const params = new URLSearchParams(searchParams);

    if (!value || value === "newest") {
      params.delete("sort");
    } else {
      params.set("sort", value);
    }

    params.delete("page");
    setSearchParams(params);
    window.scrollTo({ top: 0 });
  };

  const sponsoredCars = useMemo(() => {
    if (!showSponsored) return [];
    const cars = sponsoredData?.cars || [];
    if (!fixedProvince) return cars;
    if (fixedProvince === LOCATION_AFGHANISTAN) {
      return cars.filter((car) => {
        const province = String(car.province || "").trim();
        return province && ![
          LOCATION_DUBAI,
          LOCATION_USA_AUCTION,
          LOCATION_ON_THE_WAY.AMERICA_TO_HERAT,
          LOCATION_ON_THE_WAY.DUBAI_TO_HERAT,
        ].some((specialLocation) => sameLocation(province, specialLocation));
      });
    }
    return cars.filter((car) => sameLocation(car.province, fixedProvince));
  }, [showSponsored, sponsoredData, fixedProvince]);

  const gridCars = useMemo(() => {
    const cars = listedCars;

    if (!fixedProvince || sponsoredCars.length === 0) {
      return cars;
    }

    const sponsoredIds = new Set(sponsoredCars.map((car) => car._id));
    return cars.filter((car) => !sponsoredIds.has(car._id));
  }, [listedCars, fixedProvince, sponsoredCars]);

  return (
    <div className="container-listing py-10 sm:py-14">
      <div className="relative z-10 mb-8 pt-16 sm:pt-20">
        {fixedProvince && (
          <section
            aria-labelledby="category-title"
            className="relative h-60 overflow-hidden rounded-2xl shadow-card sm:h-72 lg:h-80"
          >
            <img
              src={categoryBanner}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/55 to-black/20"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"
            />
            <div className="relative flex h-full flex-col justify-center px-5 pb-10 sm:px-8 sm:pb-12 lg:px-10">
              <h1
                id="category-title"
                className="font-display text-3xl font-bold leading-tight text-white drop-shadow-md sm:text-4xl lg:text-5xl"
              >
                {categoryTitle}
              </h1>
              {categorySubtitle && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base">
                  {categorySubtitle}
                </p>
              )}
            </div>
          </section>
        )}

        <div
          className={
            fixedProvince
              ? "relative z-10 -mt-7 mx-3 flex flex-wrap items-center gap-2 rounded-lg border border-card bg-card px-3 py-2 shadow-lg sm:-mt-8 sm:mx-6 sm:gap-2.5 sm:px-4"
              : "flex w-full items-center justify-end gap-2.5 rounded-lg border border-card bg-card px-3 py-2 shadow-sm sm:gap-3 sm:px-4"
          }
        >
          {fixedProvince && (
            <>
              <div className="w-full sm:min-w-36 sm:flex-1">
                <SearchableSelect
                  id="category-brand"
                  label={t("filters.brand")}
                  labelClassName="sr-only"
                  value={pendingFilters.brand}
                  onChange={updatePendingBrand}
                  onClear={() => clearCategoryField("brand")}
                  showClearButton
                  compact
                  options={brandOptions}
                  placeholder={
                    carOptionsLoading
                      ? t("select.loading", { ns: "common" })
                      : carOptionsError
                        ? t("filters.optionsUnavailable")
                        : t("filters.anyBrand")
                  }
                  disabled={carOptionsLoading || !!carOptionsError}
                />
              </div>

              <div className="w-full sm:min-w-36 sm:flex-1">
                <SearchableSelect
                  id="category-model"
                  label={t("filters.model")}
                  labelClassName="sr-only"
                  value={pendingFilters.model}
                  onChange={(model) =>
                    setPendingFilters((previous) => ({ ...previous, model }))
                  }
                  onClear={() => clearCategoryField("model")}
                  showClearButton
                  compact
                  options={modelOptions}
                  placeholder={
                    carOptionsLoading
                      ? t("select.loading", { ns: "common" })
                      : carOptionsError
                        ? t("filters.optionsUnavailable")
                        : t("filters.anyModel")
                  }
                  disabled={
                    !pendingFilters.brand ||
                    carOptionsLoading ||
                    !!carOptionsError
                  }
                  disabledLabel={
                    carOptionsError
                      ? t("filters.optionsUnavailable")
                      : pendingFilters.brand
                        ? undefined
                        : t("filters.selectBrandFirst")
                  }
                />
              </div>

              <div className="w-full sm:min-w-36 sm:flex-1">
                <SearchableSelect
                  id="category-year"
                  label={t("specs.year")}
                  labelClassName="sr-only"
                  value={pendingFilters.year}
                  onChange={(year) =>
                    setPendingFilters((previous) => ({ ...previous, year }))
                  }
                  onClear={() => clearCategoryField("year")}
                  showClearButton
                  compact
                  options={yearOptions}
                  placeholder={
                    carOptionsLoading
                      ? t("select.loading", { ns: "common" })
                      : carOptionsError
                        ? t("filters.optionsUnavailable")
                        : t("filters.anyYear")
                  }
                  disabled={carOptionsLoading || !!carOptionsError}
                />
              </div>

              <button
                type="button"
                onClick={handleCategorySearch}
                className="ms-auto inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-md bg-brand px-5 text-xs font-semibold tracking-wide text-white shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-dark hover:shadow-[0_5px_18px_rgba(37,99,235,0.25)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:gap-2 sm:text-sm"
              >
                <SearchIcon className="h-3.5 w-3.5 shrink-0 text-white sm:h-4 sm:w-4" />
                <span>{t("select.search", { ns: "common" })}</span>
              </button>
            </>
          )}

          {!fixedProvince && (
            <button
              type="button"
              onClick={() => setMobilePanelOpen(true)}
              className="inline-flex h-11 min-w-[104px] items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-semibold tracking-wide text-white shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-dark hover:shadow-[0_5px_18px_rgba(37,99,235,0.25)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:h-12 sm:min-w-[120px] sm:gap-2 sm:px-5 sm:text-sm"
            >
              <FilterIcon className="h-3.5 w-3.5 shrink-0 text-white sm:h-4 sm:w-4" />
              <span>
                {t("results.filters")}
                {activeCount > 0 && ` (${activeCount})`}
              </span>
            </button>
          )}

          <label htmlFor="filter-sort" className="sr-only">
            {t("results.sortLabel")}
          </label>

          <div className="relative shrink-0">
            <select
              id="filter-sort"
              value={sort}
              onChange={(event) => handleSortChange(event.target.value)}
              className="peer absolute inset-0 z-10 w-full cursor-pointer opacity-0"
              aria-label={t("results.sortOptions")}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {label("sort", option.value)}
                </option>
              ))}
            </select>

            <button
              type="button"
              className={
                fixedProvince
                  ? "inline-flex h-12 min-w-[104px] items-center justify-center gap-1.5 rounded-md border border-card bg-white/70 px-4 text-xs font-semibold text-bone shadow-sm backdrop-blur-md transition-all duration-200 hover:border-brass hover:text-brass-dark peer-focus-visible:ring-2 peer-focus-visible:ring-brass/40 sm:min-w-[120px] sm:gap-2 sm:px-5 sm:text-sm"
                  : "inline-flex h-11 min-w-[104px] items-center justify-center gap-1.5 rounded-lg border border-card bg-white/70 px-4 text-xs font-semibold text-bone shadow-sm backdrop-blur-md transition-all duration-200 hover:border-brass hover:text-brass-dark peer-focus-visible:ring-2 peer-focus-visible:ring-brass/40 sm:h-12 sm:min-w-[120px] sm:gap-2 sm:px-5 sm:text-sm"
              }
            >
              <span>{t("results.sortButton")}</span>
              <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-icon-accent sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>
      </div>

      {!fixedProvince && (
        <FilterSheet
          open={mobilePanelOpen}
          onClose={() => setMobilePanelOpen(false)}
        >
          <FilterPanel
            initialValues={filters}
            onApply={applyFilters}
            onReset={resetFilters}
          />
        </FilterSheet>
      )}

      {activeChips.length > 0 && (
        <div className="mb-8 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => removeChip(chip.keys)}
              className="inline-flex items-center gap-1.5 rounded-full border border-brass/30 bg-brass/12 py-1.5 ps-3.5 pe-2.5 text-xs font-semibold text-brass-dark transition-colors hover:bg-brass/20"
            >
              {chip.label}
              <CloseIcon className="h-3 w-3" />
            </button>
          ))}

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center rounded-full bg-brass px-4 py-1.5 text-xs font-semibold text-graphite-950 shadow-sm transition-all hover:bg-brass-dark"
          >
            {t("results.resetFilter")}
          </button>
        </div>
      )}

      {/* SPONSORED VEHICLES */}
      {!error && !loading && sponsoredCars.length > 0 && (
        <div className="mb-8 sm:mb-10">
          <section aria-labelledby="sponsored-heading">
            <h2
              id="sponsored-heading"
              className="mb-4 font-display text-xl font-bold leading-tight text-section-light sm:text-2xl"
            >
              {t("results.sponsored")}
            </h2>

            <CarCardRow label={t("results.sponsoredRow")}>
              {sponsoredCars.map((car) => (
                <CarCard
                  key={car._id}
                  car={car}
                  premium
                  sponsored
                  variant="compact"
                />
              ))}
            </CarCardRow>
          </section>
        </div>
      )}

      {error ? (
        <ErrorState onRetry={refetch} />
        ) : loading ? (
          <CarCardGrid dense>
            {Array.from({ length: LIMIT }).map((_, index) => (
              <CompactCardSkeleton key={index} />
            ))}
          </CarCardGrid>
        ) : gridCars.length || sponsoredCars.length ? (
          <>
            {gridCars.length > 0 && (
              <>
                <h2 className="font-display text-base sm:text-lg font-medium text-bone mb-6">
                  {t("results.discoverTitle")}
                </h2>

                {isUsaPage ? (
                  <div className="space-y-4 sm:space-y-5">
                    {gridCars.map((car) => (
                      <UsaAuctionRow key={car._id} car={car} />
                    ))}
                  </div>
                ) : (
                  <CarCardGrid dense>
                    {gridCars.map((car) => (
                      <CarCard
                        key={car._id}
                        car={car}
                        variant="compact"
                      />
                    ))}
                  </CarCardGrid>
                )}
              </>
            )}

            <InfiniteScrollFooter
              hasMore={hasMore}
              loadingMore={loadingMore}
              loadMoreError={loadMoreError}
              onRetry={retryLoadMore}
              sentinelRef={sentinelRef}
            />
          </>
        ) : (
          <EmptyState
            icon={<CarFrontIcon className="h-8 w-8" />}
            title={t("results.noVehiclesAvailable")}
          />
        )}
    </div>
  );
}
