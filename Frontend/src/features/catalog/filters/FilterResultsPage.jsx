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
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();

// Only the requested filter fields are applied through the filter panel.
const FILTER_KEYS = [
  "brand",
  "model",
  "province",
  "color",
  "minYear",
  "maxYear",
  "fuelType",
  "transmission",
  "bodyType",
  "engineCC",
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

const DIRECT_LABEL_KEYS = ["brand", "model"];

// Fixed backend values with a translated label in options.json.
const OPTION_LABEL_KEYS = [
  { key: "province", group: "province" },
  { key: "color", group: "color" },
  { key: "fuelType", group: "fuelType" },
  { key: "transmission", group: "transmission" },
  { key: "bodyType", group: "bodyType" },
];

// Whole sentences per case (not "prefix + fragment") so each language can
// order the words naturally. Keys live in catalog.json under chips.*
const RANGE_KEY_GROUPS = [
  { minKey: "minYear", maxKey: "maxYear", chip: "year" },
];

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
        // Make/model stay as selected; colour is translated below.
        label: filters[key],
        keys: [key],
      });
    }
  });

  OPTION_LABEL_KEYS.forEach(({ key, group }) => {
    if (filters[key]) {
      chips.push({
        id: key,
        label: label(group, filters[key]),
        keys: [key],
      });
    }
  });

  if (filters.engineCC) {
    chips.push({
      id: "engineCC",
      label: t("chips.engineCc", { value: filters.engineCC }),
      keys: ["engineCC"],
    });
  }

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

  // Inline filters (Make / Model / Year / Fuel Type / Transmission /
  // Body Type / Engine Type, on All Cars and every category page).
  // Picked values wait in `pendingFilters` until Search is clicked, so the
  // fields keep showing what the user chose. The applied values live in the
  // URL (?brand=&model=&minYear=&maxYear=&fuelType=&transmission=
  // &bodyType=&engineCC=), so sort changes, refreshes and shared links
  // keep them. The single Year is stored as minYear == maxYear, which the
  // backend reads as one exact year ($gte and $lte the same value). A
  // min/max year range applied from the All Cars filter panel is left
  // untouched by an inline Search that did not edit the Year field.
  // "Engine Type" filters on engineCC: that is the engine value every
  // ordinary listing carries (engineType is USA-Auction-only free text).
  const pendingFromParams = () => {
    const minYear = searchParams.get("minYear") || "";
    const maxYear = searchParams.get("maxYear") || "";
    return {
      brand: searchParams.get("brand") || "",
      model: searchParams.get("model") || "",
      province: searchParams.get("province") || "",
      year: minYear && minYear === maxYear ? minYear : "",
      fuelType: searchParams.get("fuelType") || "",
      transmission: searchParams.get("transmission") || "",
      bodyType: searchParams.get("bodyType") || "",
      engineCC: searchParams.get("engineCC") || "",
    };
  };
  const [pendingFilters, setPendingFilters] = useState(pendingFromParams);
  const justAppliedRef = useRef(false);
  const yearEditedRef = useRef(false);

  // A back/forward navigation (or a panel apply / chip removal) that
  // changes the applied inline values re-syncs the fields. A sort change
  // does not touch this key, so unsearched picks survive changing the sort.
  const appliedKey = JSON.stringify([
    searchParams.get("brand") || "",
    searchParams.get("model") || "",
    searchParams.get("province") || "",
    searchParams.get("minYear") || "",
    searchParams.get("maxYear") || "",
    searchParams.get("fuelType") || "",
    searchParams.get("transmission") || "",
    searchParams.get("bodyType") || "",
    searchParams.get("engineCC") || "",
  ]);
  useEffect(() => {
    if (justAppliedRef.current) {
      justAppliedRef.current = false;
      return;
    }
    yearEditedRef.current = false;
    setPendingFilters(pendingFromParams());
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
  const locationOptions = (carOptions?.provinces ?? []).map((province) => ({
    value: province,
    label: label("province", province),
  }));
  const fuelTypeOptions = (carOptions?.fuelTypes ?? []).map((fuelType) => ({
    value: fuelType,
    label: label("fuelType", fuelType),
  }));
  const transmissionOptions = (carOptions?.transmissions ?? []).map(
    (transmission) => ({
      value: transmission,
      label: label("transmission", transmission),
    }),
  );
  const bodyTypeOptions = (carOptions?.bodyTypes ?? []).map((bodyType) => ({
    value: bodyType,
    label: label("bodyType", bodyType),
  }));
  const engineTypeOptions = (carOptions?.engineCC ?? []).map((engineCC) => ({
    value: String(engineCC),
    label: t("specs.engineCc", { value: engineCC }),
  }));

  const inlinePlaceholder = (anyKey) =>
    carOptionsLoading
      ? t("select.loading", { ns: "common" })
      : carOptionsError
        ? t("filters.optionsUnavailable")
        : t(anyKey);

  const updatePendingBrand = (brand) =>
    setPendingFilters((previous) => ({ ...previous, brand, model: "" }));

  const updatePending = (key, value) => {
    if (key === "year") yearEditedRef.current = true;
    setPendingFilters((previous) => ({ ...previous, [key]: value }));
  };

  const applyInlineFilters = (values) => {
    const params = new URLSearchParams(searchParams);
    if (values.brand) params.set("brand", values.brand);
    else params.delete("brand");
    if (values.model) params.set("model", values.model);
    else params.delete("model");
    if (!fixedProvince) {
      if (values.province) params.set("province", values.province);
      else params.delete("province");
    }
    if (values.year) {
      params.set("minYear", values.year);
      params.set("maxYear", values.year);
    } else if (yearEditedRef.current) {
      params.delete("minYear");
      params.delete("maxYear");
    }
    // Year untouched and empty: keep any min/max range already in the URL
    // (applied from the All Cars filter panel) exactly as it is.
    ["fuelType", "transmission", "bodyType", "engineCC"].forEach((key) => {
      if (values[key]) params.set(key, values[key]);
      else params.delete(key);
    });
    params.delete("page");
    yearEditedRef.current = false;
    justAppliedRef.current = true;
    setSearchParams(params);
    window.scrollTo({ top: 0 });
  };

  const handleInlineSearch = () => applyInlineFilters(pendingFilters);

  // The × in a field removes that filter at once: clear the field (and the
  // model when the brand goes — a model belongs to its brand), then search
  // with the rest, so the fields always show exactly what the list is
  // filtered by afterwards.
  const clearInlineField = (key) => {
    if (key === "year") yearEditedRef.current = true;
    const cleared = { ...pendingFilters, [key]: "" };
    if (key === "brand") cleared.model = "";
    setPendingFilters(cleared);
    applyInlineFilters(cleared);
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
            fuelType: searchParams.get("fuelType") || "",
            transmission: searchParams.get("transmission") || "",
            bodyType: searchParams.get("bodyType") || "",
            engineCC: searchParams.get("engineCC") || "",
            sort,
          }
        : paramsToFilters(searchParams),
    [fixedProvince, searchParams, sort],
  );

  const activeCount = fixedProvince
    ? 0
    : FILTER_KEYS.filter((key) => key !== "sort" && filters[key]).length;

  const activeChips = useMemo(
    () => (fixedProvince ? [] : buildActiveChips(filters, t, label)),
    [filters, fixedProvince, t, label],
  );

  // The router still passes an English fixedTitle; the shown title is looked
  // up by the category value and falls back to that English title.
const categoryTitle = fixedProvince
  ? t(`categories.${optionKey(fixedProvince)}`, { defaultValue: fixedTitle })
  : t("categories.allCars", { defaultValue: "All Cars" });

// One banner per category page: same size, layout and overlay everywhere,
// only the photo and the subtitle change. The photos are the site's own
// Frontend/public/Images files, so this patch stays text-only and the
// images load exactly like the hero and About photos already do.
const CATEGORY_BANNERS = {
  all_cars: "/Images/Banner All Cars.jpg",
  afghanistan: "/Images/Banner AFG Imported.jpg",
  dubai: "/Images/Banner Dubai.jpg",
  from_america_to_herat: "/Images/Banner From America to herat.jpg",
  from_dubai_to_herat: "/Images/Banner From Dubai to herat.jpg",
  usa_auction_cars: "/Images/Banner USA auction car.jpg",
};
const categoryKey = fixedProvince ? optionKey(fixedProvince) : "all_cars";
const categoryBanner = CATEGORY_BANNERS[categoryKey] || "/Images/Pic4.jpg";
const categorySubtitle = fixedProvince
  ? t(`categoryDescriptions.${categoryKey}`, { defaultValue: "" })
  : t("categoryDescriptions.allCars", {
      defaultValue:
        "Browse every vehicle listed on Safar — all makes, all provinces, in one place.",
    });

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
        return (
          province &&
          ![
            LOCATION_DUBAI,
            LOCATION_USA_AUCTION,
            LOCATION_ON_THE_WAY.AMERICA_TO_HERAT,
            LOCATION_ON_THE_WAY.DUBAI_TO_HERAT,
          ].some((specialLocation) => sameLocation(province, specialLocation))
        );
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
        {categoryTitle && (
          <section
            aria-labelledby="category-title"
            className="relative h-44 overflow-hidden rounded-2xl shadow-card sm:h-52 lg:h-60"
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

        {/* Same floating row on All Cars and every category tab: same
            overlap, margins, padding and shadow, so the alignment matches
            across tabs. Fields wrap proportionally below xl (two per row
            on phones, equal flexible widths above) and sit in one row
            from xl up. */}
<div className="relative z-10 -mt-6 mx-0 flex flex-wrap items-center gap-1.5 rounded-lg border border-card bg-card px-2 py-1 shadow-lg sm:-mt-8 sm:mx-6 sm:gap-2 sm:px-3 sm:py-1.5 xl:flex-nowrap [&_button.h-11]:h-9 [&_button.h-11]:text-[11px] [&_button.h-11]:leading-tight [&_button>span]:whitespace-normal [&_button>span]:overflow-visible [&_button>span]:text-clip [&_button>span]:break-words [&_button>span.pe-9]:pe-6 [&_button.h-6]:end-7 [&_button.h-11>svg]:h-3.5 [&_button.h-11>svg]:w-3.5 sm:[&_button.h-11]:h-11 sm:[&_button.h-11]:text-sm sm:[&_button.h-11]:leading-5 sm:[&_button>span]:truncate sm:[&_button>span.pe-9]:pe-9 sm:[&_button.h-6]:end-9 sm:[&_button.h-11>svg]:h-4 sm:[&_button.h-11>svg]:w-4">
          {/* One row, left to right, equal-width fields (lg and up; the
              fields wrap below that so they stay usable on small screens):
              Make → Model → Year → Fuel Type → Transmission → Body Type
              → Engine Type → Search, then More Filters (All Cars) and
              Sort. */}
          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-brand"
              label={t("filters.brand")}
              labelClassName="sr-only"
              value={pendingFilters.brand}
              onChange={updatePendingBrand}
              onClear={() => clearInlineField("brand")}
              showClearButton
              compact
              options={brandOptions}
              placeholder={inlinePlaceholder("filters.anyBrand")}
              disabled={carOptionsLoading || !!carOptionsError}
            />
          </div>

          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-model"
              label={t("filters.model")}
              labelClassName="sr-only"
              value={pendingFilters.model}
              onChange={(model) => updatePending("model", model)}
              onClear={() => clearInlineField("model")}
              showClearButton
              compact
              options={modelOptions}
              placeholder={inlinePlaceholder("filters.anyModel")}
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

          {!fixedProvince && (
            <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
              <SearchableSelect
                id="inline-location"
                label={t("filters.location")}
                labelClassName="sr-only"
                value={pendingFilters.province}
                onChange={(province) => updatePending("province", province)}
                onClear={() => clearInlineField("province")}
                showClearButton
                compact
                options={locationOptions}
                placeholder={inlinePlaceholder("filters.anyLocation")}
                disabled={carOptionsLoading || !!carOptionsError}
              />
            </div>
          )}

          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-year"
              label={t("specs.year")}
              labelClassName="sr-only"
              value={pendingFilters.year}
              onChange={(value) => updatePending("year", value)}
              onClear={() => clearInlineField("year")}
              showClearButton
              compact
              options={yearOptions}
              placeholder={inlinePlaceholder("filters.anyYear")}
              disabled={carOptionsLoading || !!carOptionsError}
            />
          </div>

          {fixedProvince && (
            <>
          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-fuel-type"
              label={t("specs.fuelType")}
              labelClassName="sr-only"
              value={pendingFilters.fuelType}
              onChange={(value) => updatePending("fuelType", value)}
              onClear={() => clearInlineField("fuelType")}
              showClearButton
              compact
              options={fuelTypeOptions}
              placeholder={inlinePlaceholder("filters.anyFuelType")}
              disabled={carOptionsLoading || !!carOptionsError}
            />
          </div>

          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-transmission"
              label={t("specs.transmission")}
              labelClassName="sr-only"
              value={pendingFilters.transmission}
              onChange={(value) => updatePending("transmission", value)}
              onClear={() => clearInlineField("transmission")}
              showClearButton
              compact
              options={transmissionOptions}
              placeholder={inlinePlaceholder("filters.anyTransmission")}
              disabled={carOptionsLoading || !!carOptionsError}
            />
          </div>

          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-body-type"
              label={t("specs.bodyType")}
              labelClassName="sr-only"
              value={pendingFilters.bodyType}
              onChange={(value) => updatePending("bodyType", value)}
              onClear={() => clearInlineField("bodyType")}
              showClearButton
              compact
              options={bodyTypeOptions}
              placeholder={inlinePlaceholder("filters.anyBodyType")}
              disabled={carOptionsLoading || !!carOptionsError}
            />
          </div>

          <div className="w-[calc(50%-0.25rem)] sm:min-w-32 sm:flex-1 lg:min-w-36 xl:min-w-0">
            <SearchableSelect
              id="inline-engine-type"
              label={t("filters.engineType")}
              labelClassName="sr-only"
              value={pendingFilters.engineCC}
              onChange={(value) => updatePending("engineCC", value)}
              onClear={() => clearInlineField("engineCC")}
              showClearButton
              compact
              options={engineTypeOptions}
              placeholder={inlinePlaceholder("filters.anyEngineType")}
              disabled={carOptionsLoading || !!carOptionsError}
            />
          </div>
            </>
          )}

          <button
            type="button"
            onClick={handleInlineSearch}
            className="inline-flex h-11 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-md bg-brand px-4 text-xs font-semibold tracking-wide text-white shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-dark hover:shadow-[0_5px_18px_rgba(37,99,235,0.25)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:flex-none sm:gap-2 sm:px-5 sm:text-sm"
          >
            <SearchIcon className="h-3.5 w-3.5 shrink-0 text-white sm:h-4 sm:w-4" />
            <span>{t("select.search", { ns: "common" })}</span>
          </button>

          {!fixedProvince && (
            <button
              type="button"
              onClick={() => setMobilePanelOpen(true)}
              className="inline-flex h-11 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-md bg-brand px-3 text-xs font-semibold tracking-wide text-white shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-dark hover:shadow-[0_5px_18px_rgba(37,99,235,0.25)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-w-[132px] sm:flex-none sm:gap-2 sm:px-4 sm:text-sm"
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

          <div
  className={
    fixedProvince
      ? "relative flex-1 shrink-0 sm:flex-none"
      : "relative w-full shrink-0 sm:w-auto sm:flex-none"
  }
>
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
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-card bg-white/70 px-3 text-xs font-semibold text-bone shadow-sm backdrop-blur-md transition-all duration-200 hover:border-brass hover:text-brass-dark peer-focus-visible:ring-2 peer-focus-visible:ring-brass/40 sm:min-w-[104px] sm:gap-2 sm:px-4 sm:text-sm"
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
                    <CarCard key={car._id} car={car} variant="compact" />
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
