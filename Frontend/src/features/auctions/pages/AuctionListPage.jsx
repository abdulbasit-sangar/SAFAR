import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import { fetchAuctionVehicles } from "../../../services/auctions/auctionsApi.js";
import { AuctionVehicleCard } from "../components/AuctionVehicleCard.jsx";
import { AuctionFilters } from "../components/AuctionFilters.jsx";
import { HowItWorksSection } from "../components/HowItWorksSection.jsx";
import { EmptyState } from "../../../shared/components/EmptyState.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { CarCardSkeleton } from "../../../shared/components/Skeleton.jsx";
import { Pagination } from "../../../shared/components/Pagination.jsx";

// Public list   classic page pagination (not infinite scroll): the
// auction API returns { vehicles, pagination } and the shared Pagination
// component consumes it directly. Filters live in the URL query string
// so a filtered view is shareable and survives a reload.
const FILTER_KEYS = [
  "make",
  "model",
  "yearFrom",
  "yearTo",
  "state",
  "titleType",
  "minPrice",
  "maxPrice",
  "auctionStatus",
  "runAndDrive",
  "sort",
];

const readFilters = (params) => {
  const filters = { sort: "upcoming" };
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) filters[key] = value;
  }
  return filters;
};

export const AuctionListPage = () => {
  const { t } = useTranslation("auction");
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page") || 1);
  const filters = readFilters(searchParams);

  const fetcher = useCallback(
    async ({ signal }) => {
      const params = { ...filters, page, limit: 12 };
      if (params.minPrice)
        params.minBidCents = Math.round(Number(params.minPrice) * 100);
      if (params.maxPrice)
        params.maxBidCents = Math.round(Number(params.maxPrice) * 100);
      delete params.minPrice;
      delete params.maxPrice;
      return fetchAuctionVehicles(params, signal);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchParams.toString()],
  );
  const { data, error, loading, refetch } = useAsyncData(fetcher, [
    searchParams.toString(),
  ]);

  const setFilters = (next) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (
        value !== undefined &&
        value !== null &&
        value !== "" &&
        !(key === "sort" && value === "upcoming")
      ) {
        params.set(key, value);
      }
    }
    params.set("page", "1");
    setSearchParams(params);
  };
  const clearFilters = () => setSearchParams(new URLSearchParams());
  const onPageChange = (nextPage) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", String(nextPage));
    setSearchParams(params);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const vehicles = data?.vehicles || [];
  const pagination = data?.pagination;

  return (
    <main className="container-listing mx-auto px-4 py-6 sm:py-8">
      <header className="mb-6">
        <h1 className="font-display text-2xl font-bold text-bone sm:text-3xl">
          {t("list.title")}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-ash sm:text-base">
          {t("subtitle")}
        </p>
        <p className="mt-2 max-w-3xl text-xs text-ash">{t("disclaimer")}</p>
      </header>

      <AuctionFilters
        filters={filters}
        onChange={setFilters}
        onClear={clearFilters}
      />

      {error ? (
        <ErrorState onRetry={refetch} />
      ) : loading && !data ? (
        <div
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <CarCardSkeleton key={i} />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <EmptyState
          compact
          title={t("list.emptyTitle")}
          description={t("list.emptyDescription")}
          actionLabel={t("filters.clear")}
          onAction={clearFilters}
        />
      ) : (
        <>
          <p className="mt-6 text-sm text-ash" role="status">
            {t("list.results", {
              count: pagination?.totalVehicles ?? vehicles.length,
            })}
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {vehicles.map((vehicle) => (
              <AuctionVehicleCard key={vehicle._id} vehicle={vehicle} />
            ))}
          </div>
          {pagination && (
            <Pagination pagination={pagination} onPageChange={onPageChange} />
          )}
        </>
      )}

      <div className="mt-10">
        <HowItWorksSection />
      </div>
    </main>
  );
};

// Default export: AppRouter lazy-loads this page with React.lazy(),
// which requires a default export (every existing page uses one).
export default AuctionListPage;
