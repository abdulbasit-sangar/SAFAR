import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatCents } from "../utils/auctionMoney.js";
import { formatAuctionDate } from "../utils/auctionDates.js";
import {
  formatMileage,
  getPrimaryImage,
} from "../../../shared/utils/format.js";
import { AuctionStatusBadge } from "./AuctionStatusBadge.jsx";
import { AuctionCountdown } from "./AuctionCountdown.jsx";

export const AuctionVehicleCard = ({ vehicle }) => {
  const { t } = useTranslation("auction");
  const image = getPrimaryImage(vehicle);
  const to = `/usa-auction-cars/${vehicle.slug || vehicle._id}`;
  return (
    <article className="overflow-hidden rounded-premium-lg border border-card bg-card shadow-card transition-shadow duration-300 hover:shadow-card-hover">
      <Link
        to={to}
        className="block"
        aria-label={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-graphite-100">
          {image ? (
            <img
              src={image}
              alt={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-ash">
              {vehicle.make} {vehicle.model}
            </div>
          )}
          <div className="absolute start-3 top-3">
            <AuctionStatusBadge status={vehicle.auctionStatus} />
          </div>
        </div>
      </Link>
      <div className="p-4">
        <Link to={to} className="block">
          <h3 className="font-display text-lg font-semibold text-bone">
            {vehicle.year} {vehicle.make} {vehicle.model}
            {vehicle.trim ? ` ${vehicle.trim}` : ""}
          </h3>
        </Link>
        <p className="mt-1 text-sm text-ash">
          {[vehicle.location?.city, vehicle.location?.state]
            .filter(Boolean)
            .join(", ")}
          {vehicle.mileage !== null && vehicle.mileage !== undefined
            ? ` · ${formatMileage(vehicle.mileage, vehicle.mileageUnit)}`
            : ""}
          {vehicle.titleType ? ` · ${vehicle.titleType}` : ""}
        </p>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-xs text-ash">{t("card.currentBid")}</p>
            <p className="font-display text-xl font-bold text-bone">
              {vehicle.currentBidCents !== null &&
              vehicle.currentBidCents !== undefined
                ? formatCents(
                    vehicle.currentBidCents,
                    vehicle.currentBidCurrency,
                  )
                : " "}
            </p>
            {vehicle.auctionAt && (
              <p className="mt-1 text-xs text-ash">
                {t("card.auctionAt")}:{" "}
                {formatAuctionDate(vehicle.auctionAt, vehicle.auctionTimezone)}
              </p>
            )}
          </div>
          <AuctionCountdown auctionAt={vehicle.auctionAt} />
        </div>
        <Link
          to={to}
          className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
        >
          {t("card.viewDetails")}
        </Link>
      </div>
    </article>
  );
};
