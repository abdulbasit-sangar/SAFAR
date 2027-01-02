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
  CheckIcon,
  FilterIcon,
  CloseIcon,
  MileageLowToHighIcon,
  PriceHighToLowIcon,
  PriceLowToHighIcon,
  SearchIcon,
} from "../../../shared/components/icons.jsx";

// The only three sort options offered in the Filter & Sort drawer,
// shown as selectable chips in one row, each with its own clear icon.
// The two price options are mutually exclusive; Mileage is a separate
// criterion and toggles independently alongside either price option.
// Both picked = one combined backend sort ("price_asc,mileage_low":
// price first, then mileage). Values map to the backend SORT_MAP
// exactly as before; the default order (newest, or sale time on the
// USA page) applies when none is picked.
const SORT_ROW_OPTIONS = [
  { value: "price_asc", kind: "price", Icon: PriceLowToHighIcon },
  { value: "price_desc", kind: "price", Icon: PriceHighToLowIcon },
  { value: "mileage_low", kind: "mileage", Icon: MileageLowToHighIcon },
];

// Split a (possibly combined) sort value into its price and mileage
// parts. Legacy single values (newest / sale_time / …) select no chip.
const parseSortSelection = (sortValue) => {
  const parts = String(sortValue || "").split(",");
  return {
    priceSort:
      parts.find((part) => part === "price_asc" || part === "price_desc") || "",
    mileageSort: parts.includes("mileage_low"),
  };
};

const LIMIT = 12;
const SPONSORED_LIMIT = 20;

const CompactCardSkeleton = () => (
  <div className="overflow-hidden rounded-lg border border-card bg-card shadow-card">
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
  "registrationNumber",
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

  if (filters.registrationNumber) {
    chips.push({
      id: "registrationNumber",
      label: t("chips.registrationNumber", {
        value: filters.registrationNumber,
      }),
      keys: ["registrationNumber"],
    });
  }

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

  // Sort picked inside the combined Filter & Sort drawer. Like the filter
  // fields, it waits in pending state and is written to the URL only on
  // Apply, so closing the drawer changes nothing. Price and mileage are
  // tracked separately: price options exclude each other, mileage
  // toggles on its own alongside either of them.
  const [pendingPriceSort, setPendingPriceSort] = useState(
    () => parseSortSelection(sort).priceSort,
  );
  const [pendingMileageSort, setPendingMileageSort] = useState(
    () => parseSortSelection(sort).mileageSort,
  );
  const syncPendingSort = () => {
    const selection = parseSortSelection(sort);
    setPendingPriceSort(selection.priceSort);
    setPendingMileageSort(selection.mileageSort);
  };

  // Header Filter button (mobile, below lg): on this page it fires
  // "safar:open-filters"; from other pages it navigates here with
  // ?openFilters=1. Either way the same Filter & Sort sheet opens,
  // and the param is removed so refresh/back does not reopen it.
  useEffect(() => {
    const openSheet = () => {
      syncPendingSort();
      setMobilePanelOpen(true);
    };
    window.addEventListener("safar:open-filters", openSheet);
    return () => window.removeEventListener("safar:open-filters", openSheet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort]);

  useEffect(() => {
    if (searchParams.get("openFilters") !== "1") return;
    syncPendingSort();
    setMobilePanelOpen(true);
    const params = new URLSearchParams(searchParams);
    params.delete("openFilters");
    setSearchParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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
  // cached/deduped)   brands, models per brand, years. No hardcoded lists.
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
  // model when the brand goes   a model belongs to its brand), then search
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
            color: searchParams.get("color") || "",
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

  const activeCount = FILTER_KEYS.filter(
    (key) =>
      key !== "sort" && !(fixedProvince && key === "province") && filters[key],
  ).length;

  const activeChips = useMemo(
    () =>
      buildActiveChips(
        fixedProvince ? { ...filters, province: "" } : filters,
        t,
        label,
      ),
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
          "Browse every vehicle listed on Safar   all makes, all provinces, in one place.",
      });

  const showSponsored = activeCount === 0;

  // The USA page lists big rows instead of the card grid; every other
  // page keeps the grid exactly as today.
  const isUsaPage = fixedProvince === LOCATION_USA_AUCTION;

  // Query identity: any change of filters, sort or category starts a fresh
  // list. Legacy ?page= links are ignored   the list is one continuous scroll.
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
  const { data: sponsoredData } = useAsyncData(fetchSponsored, [
    showSponsored,
    fixedProvince,
  ]);

  const applyFilters = (values) => {
    const params = new URLSearchParams();

    FILTER_KEYS.forEach((key) => {
      if (fixedProvince && key === "province") return;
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
    <div className="container-listing pb-10 pt-2.5 sm:pb-14 sm:pt-2.5 lg:pt-[68px]">
      {/* Banner picture + inline fields/Search row: desktop only.
          Below lg they are removed from display (hidden, not
          deleted, so filter state logic is untouched) and the
          header search + Filter button are the mobile entry;
          sponsored/results then start directly under the header
          with only the 10px top padding above. */}
      <div className="relative z-10 mb-8 hidden lg:block">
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
                className="font-display text-lg font-bold leading-tight text-white drop-shadow-md sm:text-2xl lg:text-3xl"
              >
                {categoryTitle}
              </h1>
              {categorySubtitle && (
                <p className="mt-1 max-w-2xl text-[10px] leading-snug text-white/90 sm:text-xs lg:text-sm">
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

          {/* Model is always displayed, disabled until a Make is
              chosen; clearing the Make disables it again. */}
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
                !pendingFilters.brand || carOptionsLoading || !!carOptionsError
              }
              disabledLabel={
                carOptionsError
                  ? t("filters.optionsUnavailable")
                  : !pendingFilters.brand
                    ? t("filters.selectBrandFirst")
                    : undefined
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

          {fixedProvince && (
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

          <button
            type="button"
            onClick={handleInlineSearch}
            className="inline-flex h-11 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-md bg-brand px-4 text-xs font-semibold tracking-wide text-white shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-dark hover:shadow-[0_5px_18px_rgba(37,99,235,0.25)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:flex-none sm:gap-2 sm:px-5 sm:text-sm lg:h-12 lg:px-6"
          >
            <SearchIcon className="h-3.5 w-3.5 shrink-0 text-white sm:h-4 sm:w-4" />
            <span>{t("select.search", { ns: "common" })}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              syncPendingSort();
              setMobilePanelOpen(true);
            }}
            // Below lg the header Filter button (under the top tabs) opens
            // this same sheet, so this duplicate button is hidden there;
            // desktop keeps it exactly as before. The inline Search
            // button stays: it applies the inline fields, a different job.
            className="hidden h-11 shrink-0 items-center justify-center gap-1.5 rounded-md bg-brand px-3 text-xs font-semibold tracking-wide text-white shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-brand-dark hover:shadow-[0_5px_18px_rgba(37,99,235,0.25)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-w-[132px] sm:gap-2 sm:px-4 sm:text-sm lg:inline-flex lg:h-12 lg:min-w-[148px] lg:px-5"
          >
            <FilterIcon className="h-3.5 w-3.5 shrink-0 text-white sm:h-4 sm:w-4" />
            <span>
              {t("results.filterAndSort")}
              {activeCount > 0 && ` (${activeCount})`}
            </span>
          </button>
        </div>
      </div>

      <FilterSheet
        open={mobilePanelOpen}
        onClose={() => setMobilePanelOpen(false)}
        title={t("results.filterAndSort")}
      >
        <FilterPanel
          sortSection={
            // Three sort chips in one row at the top of the drawer
            // fields. Price Low/High exclude each other; Mileage
            // toggles independently alongside either. The picked
            // sort is pending until Apply, exactly like the fields;
            // tapping a selected chip deselects it.
            <div className="border-b border-card py-3 lg:py-4">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ash lg:mb-2 lg:text-xs">
                {t("results.sortLabel")}
              </p>
              <div
                role="group"
                aria-label={t("results.sortLabel")}
                className="flex items-stretch gap-1.5"
              >
                {SORT_ROW_OPTIONS.map(({ value, kind, Icon }) => {
                  const selected =
                    kind === "price"
                      ? pendingPriceSort === value
                      : pendingMileageSort;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        if (kind === "price") {
                          setPendingPriceSort(selected ? "" : value);
                        } else {
                          setPendingMileageSort((current) => !current);
                        }
                      }}
                      className={
                        selected
                          ? "relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg border border-brass bg-brass/12 px-1.5 py-1.5 text-center text-[10.5px] font-semibold leading-tight text-brass-dark transition-colors lg:gap-1 lg:py-2 lg:text-[11px]"
                          : "relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg border border-card px-1.5 py-1.5 text-center text-[10.5px] font-medium leading-tight text-bone transition-colors hover:border-brass/40 hover:bg-brass/8 lg:gap-1 lg:py-2 lg:text-[11px]"
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" aria-hidden="true" />
                      <span className="min-w-0">{label("sort", value)}</span>
                      {selected && (
                        <CheckIcon
                          className="absolute end-1 top-1 h-3 w-3 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          }
          initialValues={filters}
          fixedProvince={fixedProvince}
          onApply={(values) =>
            applyFilters({
              ...values,
              // Combined price + mileage travels as one comma value
              // ("price_asc,mileage_low"); no chip picked = default
              // order, which stays out of the URL exactly as before.
              sort: [pendingPriceSort, pendingMileageSort ? "mileage_low" : ""]
                .filter(Boolean)
                .join(","),
            })
          }
          onReset={() => {
            setPendingPriceSort("");
            setPendingMileageSort(false);
            resetFilters();
          }}
        />
      </FilterSheet>

      {activeChips.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 lg:mb-8">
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
