import { useCallback, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import { fetchAuctionVehicle } from "../../../services/auctions/auctionsApi.js";
import { AuctionStatusBadge } from "../components/AuctionStatusBadge.jsx";
import { AuctionCountdown } from "../components/AuctionCountdown.jsx";
import { ExpenseBreakdown } from "../components/ExpenseBreakdown.jsx";
import { AuctionRequestForm } from "../components/AuctionRequestForm.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { Spinner } from "../../../shared/components/Spinner.jsx";
import { formatCents } from "../utils/auctionMoney.js";
import { formatAuctionDate } from "../utils/auctionDates.js";
import { formatMileage } from "../../../shared/utils/format.js";

const SPEC_ROWS = [
  ["form.engine", "engine"],
  ["form.transmission", "transmission"],
  ["form.fuel", "fuel"],
  ["form.drivetrain", "drivetrain"],
  ["form.bodyStyle", "bodyStyle"],
  ["form.exteriorColor", "exteriorColor"],
  ["form.odometerStatus", "odometerStatus"],
];

export const AuctionDetailPage = () => {
  const { t } = useTranslation("auction");
  const { slugOrId } = useParams();
  const [activeImage, setActiveImage] = useState(0);

  const fetcher = useCallback(
    ({ signal }) => fetchAuctionVehicle(slugOrId, signal),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slugOrId],
  );
  const { data, error, loading, refetch } = useAsyncData(fetcher, [slugOrId]);

  if (loading && !data) {
    return (
      <main
        className="container-listing mx-auto flex justify-center px-4 py-16"
        aria-busy="true"
      >
        <Spinner size={32} />
        <span className="sr-only">{t("detail.loading")}</span>
      </main>
    );
  }
  if (error || !data?.vehicle) {
    return (
      <main className="container-listing mx-auto px-4 py-6">
        <ErrorState onRetry={refetch} />
      </main>
    );
  }

  const { vehicle, estimate } = data;
  const images = vehicle.images || [];
  const active = images[Math.min(activeImage, Math.max(images.length - 1, 0))];

  return (
    <main className="container-listing mx-auto px-4 py-6 sm:py-8">
      <Link
        to="/usa-auction-cars"
        className="text-sm font-medium text-brass-dark hover:underline"
      >
        ← {t("list.title")}
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="relative aspect-[16/10] overflow-hidden rounded-premium-lg border border-card bg-graphite-100">
            {active ? (
              <img
                src={active.url}
                alt={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-ash">
                {vehicle.year} {vehicle.make} {vehicle.model}
              </div>
            )}
            <div className="absolute start-3 top-3">
              <AuctionStatusBadge status={vehicle.auctionStatus} />
            </div>
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((img, i) => (
                <button
                  key={img.public_id || i}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  aria-label={`Image ${i + 1}`}
                  className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${i === activeImage ? "border-brass" : "border-transparent"}`}
                >
                  <img
                    src={img.url}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          )}

          <h1 className="mt-5 font-display text-2xl font-bold text-bone sm:text-3xl">
            {vehicle.year} {vehicle.make} {vehicle.model}
            {vehicle.trim ? ` ${vehicle.trim}` : ""}
          </h1>
          <p className="mt-1 text-sm text-ash">
            {[
              vehicle.location?.city,
              vehicle.location?.state,
              vehicle.location?.yard,
            ]
              .filter(Boolean)
              .join(", ")}
            {vehicle.mileage !== null && vehicle.mileage !== undefined
              ? ` · ${formatMileage(vehicle.mileage, vehicle.mileageUnit)}`
              : ""}
          </p>

          {vehicle.description && (
            <section className="mt-6">
              <h2 className="font-display text-lg font-semibold text-bone">
                {t("detail.description")}
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm text-ash">
                {vehicle.description}
              </p>
            </section>
          )}
          {vehicle.conditionNotes && (
            <section className="mt-6">
              <h2 className="font-display text-lg font-semibold text-bone">
                {t("detail.conditionNotes")}
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm text-ash">
                {vehicle.conditionNotes}
              </p>
            </section>
          )}

          <section className="mt-6 rounded-premium-lg border border-card bg-card p-5 shadow-card">
            <h2 className="font-display text-lg font-semibold text-bone">
              {t("detail.specs")}
            </h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {SPEC_ROWS.map(([labelKey, field]) =>
                vehicle[field] ? (
                  <div key={field} className="flex justify-between gap-3">
                    <dt className="text-ash">{t(labelKey)}</dt>
                    <dd className="font-medium text-bone">{vehicle[field]}</dd>
                  </div>
                ) : null,
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.titleType")}</dt>
                <dd className="font-medium text-bone">
                  {vehicle.titleType || " "}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.primaryDamage")}</dt>
                <dd className="font-medium text-bone">
                  {vehicle.primaryDamage || " "}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.secondaryDamage")}</dt>
                <dd className="font-medium text-bone">
                  {vehicle.secondaryDamage || " "}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.runAndDrive")}</dt>
                <dd className="font-medium text-bone">
                  {t(`form.${vehicle.runAndDrive || "unknown"}`)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.keys")}</dt>
                <dd className="font-medium text-bone">
                  {t(`form.${vehicle.keys || "unknown"}`)}
                </dd>
              </div>
              {vehicle.vinLast4 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ash">{t("detail.vinLast4")}</dt>
                  <dd className="font-mono font-medium text-bone" dir="ltr">
                    …{vehicle.vinLast4}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <section
            className="rounded-premium-lg border border-card bg-card p-5 shadow-card"
            aria-label={t("detail.auctionInfo")}
          >
            <h2 className="font-display text-lg font-semibold text-bone">
              {t("detail.auctionInfo")}
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.provider")}</dt>
                <dd className="font-medium text-bone">
                  {t(`form.${vehicle.provider || "other"}`)}
                </dd>
              </div>
              {vehicle.lotNumber && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ash">{t("detail.lotNumber")}</dt>
                  <dd className="font-mono font-medium text-bone" dir="ltr">
                    {vehicle.lotNumber}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("card.currentBid")}</dt>
                <dd className="font-mono font-semibold text-bone" dir="ltr">
                  {vehicle.currentBidCents !== null &&
                  vehicle.currentBidCents !== undefined
                    ? formatCents(
                        vehicle.currentBidCents,
                        vehicle.currentBidCurrency,
                      )
                    : " "}
                </dd>
              </div>
              {vehicle.reserveCents !== null &&
                vehicle.reserveCents !== undefined && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-ash">{t("card.reserve")}</dt>
                    <dd className="font-mono font-medium text-bone" dir="ltr">
                      {formatCents(
                        vehicle.reserveCents,
                        vehicle.reserveCurrency,
                      )}
                    </dd>
                  </div>
                )}
              {vehicle.auctionAt && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ash">{t("card.auctionAt")}</dt>
                  <dd className="font-medium text-bone">
                    {formatAuctionDate(
                      vehicle.auctionAt,
                      vehicle.auctionTimezone,
                    )}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-ash">{t("detail.location")}</dt>
                <dd className="font-medium text-bone">
                  {[vehicle.location?.city, vehicle.location?.state]
                    .filter(Boolean)
                    .join(", ") || " "}
                </dd>
              </div>
            </dl>
            <div className="mt-3">
              <AuctionCountdown auctionAt={vehicle.auctionAt} />
            </div>
            {vehicle.sourceUrl && (
              <a
                href={vehicle.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-sm font-medium text-brass-dark hover:underline"
              >
                {t("detail.viewSource")} ↗
              </a>
            )}
          </section>

          {estimate ? (
            <ExpenseBreakdown quotation={estimate} />
          ) : (
            <div className="rounded-premium-lg border border-card bg-card p-5 shadow-card">
              <h3 className="font-display text-lg font-semibold text-bone">
                {t("detail.estimate")}
              </h3>
              <p className="mt-2 text-sm text-ash">{t("detail.noEstimate")}</p>
            </div>
          )}

          <AuctionRequestForm vehicleId={vehicle._id} />
        </div>
      </div>
    </main>
  );
};

// Default export: AppRouter lazy-loads this page with React.lazy(),
// which requires a default export (every existing page uses one).
export default AuctionDetailPage;
