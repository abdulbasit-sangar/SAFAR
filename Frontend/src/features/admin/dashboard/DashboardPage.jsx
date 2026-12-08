import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import { fetchAdminCars } from "../../../services/cars/carsApi.js";
import { StatCard } from "../../../shared/components/StatCard.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { useTranslation } from "react-i18next";
import {
  LOCATION_DUBAI,
  LOCATION_ON_THE_WAY,
} from "../../../shared/constants/locations.js";
import {
  CarFront,
  CheckCircle2,
  CircleDollarSign,
  EyeOff,
  MapPin,
  Package,
  Route,
  Star,
  TrendingUp,
} from "lucide-react";

const PAGE_SIZE = 50;

const fetchAllAdminCars = async () => {
  const firstPage = await fetchAdminCars({
    page: 1,
    limit: PAGE_SIZE,
  });

  const totalPages = firstPage.pagination?.totalPages ?? 1;

  if (totalPages <= 1) {
    return firstPage.cars ?? [];
  }

  const remainingPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      fetchAdminCars({
        page: index + 2,
        limit: PAGE_SIZE,
      }),
    ),
  );

  return [
    ...(firstPage.cars ?? []),
    ...remainingPages.flatMap((result) => result.cars ?? []),
  ];
};

const loadDashboardData = async () => {
  // allCars comes from GET /api/cars/admin, which the backend scopes to the
  // logged-in manager's own listings (superadmins get everything). Every
  // number below is computed from that list, so a brand-new manager account
  // correctly shows 0 everywhere until they create their first listing.
  // (The old code read Dubai / On-The-Way / Featured from the PUBLIC
  // endpoints, which always return global numbers — that's why a new
  // manager saw "Dubai cars 4".)
  const allCars = await fetchAllAdminCars();

  const hidden = allCars.filter((car) => car.isHidden === true).length;
  const sold = allCars.filter((car) => car.isSold === true).length;
  const active = allCars.filter(
    (car) => car.isHidden !== true && car.isSold !== true,
  ).length;

  // Distribution keeps the same visibility semantics the public filter used
  // (visible, non-featured), applied to the owner-scoped list.
  const visibleCars = allCars.filter(
    (car) => car.isHidden !== true && car.featured !== true,
  );
  const dubaiCars = visibleCars.filter(
    (car) => car.province === LOCATION_DUBAI,
  ).length;
  const onTheWay = visibleCars.filter(
    (car) =>
      car.province === LOCATION_ON_THE_WAY.AMERICA_TO_HERAT ||
      car.province === LOCATION_ON_THE_WAY.DUBAI_TO_HERAT,
  ).length;
  const featuredCount = allCars.filter(
    (car) => car.featured === true,
  ).length;

  return {
    total: allCars.length,
    active,
    sold,
    hidden,
    dubaiCars,
    onTheWay,
    featuredCount,
  };
};

const formatNumber = (value) =>
  new Intl.NumberFormat("en-US").format(value ?? 0);

function SectionHeading({ title }) {
  return (
    <div className="mb-5">
      <h2 className="text-lg font-semibold tracking-tight text-bone sm:text-xl">
        {title}
      </h2>
    </div>
  );
}

function OverviewCard({
  icon: Icon,
  label,
  value,
  iconClass = "text-brass",
  iconBackground = "bg-brass/10",
  tooltip,
}) {
  return (
    <div
      title={tooltip || label}
      className="group min-w-0 cursor-default rounded-2xl border border-card bg-white/[0.025] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-brass/40 hover:bg-white/[0.055] hover:shadow-lg hover:shadow-black/10 sm:p-5"
    >
      <div className="mb-5 flex items-center justify-between">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200 group-hover:bg-brass/15 ${iconBackground} ${iconClass}`}
        >
          <Icon size={19} strokeWidth={1.8} />
        </div>
        <span className="text-xs text-ash/60 transition-colors group-hover:text-brass">
          <TrendingUp size={15} />
        </span>
      </div>

      <p className="text-sm text-ash transition-colors group-hover:text-bone">
        {label}
      </p>

      <p className="mt-1 break-words text-2xl font-semibold tracking-tight text-bone sm:text-3xl">
        {formatNumber(value)}
      </p>
    </div>
  );
}

function StatusRow({ label, count, total, color, icon: Icon, title }) {
  const percentage =
    total > 0 ? Math.min(100, (count / total) * 100) : 0;

  return (
    <div
      title={title}
      className="group rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.035]"
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`shrink-0 ${color}`}>
            <Icon size={16} strokeWidth={1.8} />
          </span>
          <span className="truncate text-sm text-ash transition-colors group-hover:text-bone">
            {label}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="text-sm font-semibold tabular-nums text-bone">
            {formatNumber(count)}
          </span>
          <span className="w-10 text-right text-xs tabular-nums text-ash/70">
            {Math.round(percentage)}%
          </span>
        </div>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color.replace("text-", "bg-")}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { t } = useTranslation("admin");

  const { data, loading, error, refetch } = useAsyncData(
    loadDashboardData,
    [],
  );

  // Built during render (not memoized) so labels follow a language switch.
  const insights = !data
    ? []
    : [
        {
          label: t("dashboard.activeInventory"),
          value:
            data.total > 0
              ? `${Math.round((data.active / data.total) * 100)}%`
              : "0%",
          icon: TrendingUp,
          tooltip: t("dashboard.activeInventoryHint"),
        },
        {
          label: t("dashboard.soldInventory"),
          value:
            data.total > 0
              ? `${Math.round((data.sold / data.total) * 100)}%`
              : "0%",
          icon: CircleDollarSign,
          tooltip: t("dashboard.soldInventoryHint"),
        },
        {
          label: t("dashboard.featuredListings"),
          value: formatNumber(data.featuredCount),
          icon: Star,
          tooltip: t("dashboard.featuredListingsHint"),
        },
      ];

  const statusTitle = (label, count, total) => {
    const percentage = total > 0 ? Math.min(100, (count / total) * 100) : 0;
    return t("dashboard.statusRowTitle", {
      label,
      count: formatNumber(count),
      percent: Math.round(percentage),
    });
  };

  return (
    <div className="container-page min-h-full py-7 sm:py-10">
      <header className="mb-8 border-b border-card pb-7 sm:mb-10">
        <h1 className="break-words font-display text-2xl font-semibold tracking-tight text-bone sm:text-3xl lg:text-4xl">
          {t("dashboard.title")}
        </h1>
      </header>

      {error ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <>
          <section className="mb-10">
            <SectionHeading title={t("dashboard.inventoryOverview")} />

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <StatCard
                label={t("dashboard.totalListings")}
                value={data?.total ?? 0}
                loading={loading}
              />
              <StatCard
                label={t("dashboard.activeCars")}
                value={data?.active ?? 0}
                loading={loading}
                accent="signal"
              />
              <StatCard
                label={t("dashboard.soldCars")}
                value={data?.sold ?? 0}
                loading={loading}
              />
              <StatCard
                label={t("dashboard.hiddenCars")}
                value={data?.hidden ?? 0}
                loading={loading}
              />
            </div>
          </section>

          <section className="mb-10">
            <SectionHeading title={t("dashboard.vehicleDistribution")} />

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
              <OverviewCard
                icon={MapPin}
                label={t("dashboard.dubaiCars")}
                value={data?.dubaiCars ?? 0}
                tooltip={t("dashboard.dubaiHint")}
              />

              <OverviewCard
                icon={Route}
                label={t("dashboard.onTheWay")}
                value={data?.onTheWay ?? 0}
                iconClass="text-[#2F8F7A]"
                iconBackground="bg-[#2F8F7A]/10"
                tooltip={t("dashboard.onTheWayHint")}
              />

              <OverviewCard
                icon={Star}
                label={t("dashboard.featuredNow")}
                value={data?.featuredCount ?? 0}
                iconClass="text-[#2563EB]"
                iconBackground="bg-[#2563EB]/10"
                tooltip={t("dashboard.featuredHint")}
              />
            </div>
          </section>

          <section className="mb-10">
            <SectionHeading title={t("dashboard.listingStatus")} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
              <div className="rounded-2xl border border-card bg-white/[0.025] p-5 transition-colors hover:border-brass/40 sm:p-6 lg:col-span-3">
                <div className="mb-6 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-bone">
                      {t("dashboard.statusDistribution")}
                    </h3>
                  </div>

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brass/10 text-brass">
                    <CarFront size={20} strokeWidth={1.8} />
                  </div>
                </div>

                <div className="space-y-3">
                  <StatusRow
                    label={t("dashboard.statusActive")}
                    count={data?.active ?? 0}
                    total={data?.total ?? 0}
                    color="text-[#2F8F7A]"
                    icon={CheckCircle2}
                    title={statusTitle(
                      t("dashboard.statusActive"),
                      data?.active ?? 0,
                      data?.total ?? 0,
                    )}
                  />
                  <StatusRow
                    label={t("dashboard.statusSold")}
                    count={data?.sold ?? 0}
                    total={data?.total ?? 0}
                    color="text-brass"
                    icon={CircleDollarSign}
                    title={statusTitle(
                      t("dashboard.statusSold"),
                      data?.sold ?? 0,
                      data?.total ?? 0,
                    )}
                  />
                  <StatusRow
                    label={t("dashboard.statusHidden")}
                    count={data?.hidden ?? 0}
                    total={data?.total ?? 0}
                    color="text-[#C1493D]"
                    icon={EyeOff}
                    title={statusTitle(
                      t("dashboard.statusHidden"),
                      data?.hidden ?? 0,
                      data?.total ?? 0,
                    )}
                  />
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-card pt-4">
                  <span className="text-sm text-ash">{t("dashboard.totalInventory")}</span>
                  <span className="text-lg font-semibold tabular-nums text-bone">
                    {formatNumber(data?.total ?? 0)}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-card bg-white/[0.025] p-5 transition-colors hover:border-brass/40 sm:p-6 lg:col-span-2">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brass/10 text-brass">
                    <TrendingUp size={20} strokeWidth={1.8} />
                  </div>
                  <h3 className="font-semibold text-bone">
                    {t("dashboard.inventoryInsights")}
                  </h3>
                </div>

                <div>
                  {insights.map((item, index) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.label}
                        title={item.tooltip}
                        className={`group flex cursor-help items-center gap-3 rounded-lg px-2 py-4 transition-colors hover:bg-white/[0.04] ${
                          index > 0 ? "border-t border-card" : ""
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-brass transition-colors group-hover:bg-brass/10">
                          <Icon size={17} strokeWidth={1.8} />
                        </div>

                        <span className="min-w-0 flex-1 text-sm text-ash transition-colors group-hover:text-bone">
                          {item.label}
                        </span>

                        <span className="text-lg font-semibold tabular-nums text-bone">
                          {item.value}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <footer className="flex items-center justify-between gap-3 border-t border-card pt-5">
            <span className="text-xs text-ash">
              SAFAR Motors
            </span>
            <span className="flex items-center gap-2 text-xs text-ash/70">
              <Package size={14} />
              {t("dashboard.adminOverview")}
            </span>
          </footer>
        </>
      )}
    </div>
  );
}
