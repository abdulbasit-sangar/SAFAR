import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useOptionLabel } from "../../i18n/optionLabels.js";
import {
  carTitle,
  formatMileage,
  formatPrice,
  getPrimaryImage,
  publicCarLocation,
} from "../utils/format.js";
import { formatSaleTime } from "../utils/saleTime.js";
import { toExpenseAmount, usaEstimatedTotal } from "../utils/expenseTotals.js";
import { optimizedImageUrl, buildSrcSet } from "../utils/imagekit.js";
import {
  CalendarIcon,
  CarSilhouetteIcon,
  GaugeIcon,
  HashIcon,
  MapPinIcon,
  WhatsappIcon,
} from "./icons.jsx";

// The business WhatsApp number   the same official number already used in
// Footer.jsx, FollowUsSection.jsx and MembershipSection.jsx.
const BUSINESS_WHATSAPP_NUMBER = "93770957493";

/**
 * UsaAuctionRow   one big professional row per USA Auction Cars listing,
 * used by the USA page list instead of the card grid (see
 * FilterResultsPage.jsx). Photo at the start, details in the middle,
 * price/action at the end; stacks vertically on mobile. The flex row
 * mirrors automatically in RTL, like the rest of the site.
 *
 * Remaining price = estimated total cost minus the winning bid (the bid is
 * already inside the total, so it is subtracted exactly once). With no
 * winning bid yet, the remaining price equals the total.
 */
export const UsaAuctionRow = ({ car }) => {
  const { t } = useTranslation("catalog");
  const label = useOptionLabel();

  const total = usaEstimatedTotal(car);
  const winningBid = toExpenseAmount(car?.expenses?.copart?.winningBidPrice);
  const remaining = total - winningBid;
  const mileage = formatMileage(car.mileage, car.mileageUnit);
  const location = publicCarLocation(car);
  const saleTime = formatSaleTime(car.saleTime);
  const image = getPrimaryImage(car);

  const lotPart = car.lotNumber
    ? ` (${t("details.auctionLotNumber")} ${car.lotNumber})`
    : "";
  const whatsappHref = `https://wa.me/${BUSINESS_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    t("details.biddingMessage", { title: carTitle(car), lot: lotPart }),
  )}`;

  return (
    <article className="overflow-hidden rounded-xl border border-card bg-card shadow-card transition-[box-shadow,border-color] duration-300 hover:border-brass/40 hover:shadow-card-hover">
      <div className="flex flex-col sm:flex-row">
        {/* PHOTO   links to the detail page, like CarCard. */}
        <Link
          to={`/cars/${car._id}`}
          className="relative block w-full shrink-0 overflow-hidden bg-graphite-100 sm:w-52 lg:w-60"
          aria-label={carTitle(car)}
        >
          {image ? (
            <img
              src={optimizedImageUrl(image, { width: 480 })}
              srcSet={buildSrcSet(image)}
              sizes="(min-width: 1024px) 240px, (min-width: 640px) 208px, 90vw"
              alt={carTitle(car)}
              loading="lazy"
              decoding="async"
              width={480}
              height={300}
              className="aspect-[16/10] h-full w-full object-cover sm:aspect-auto"
            />
          ) : (
            <div className="flex aspect-[16/10] h-full w-full items-center justify-center text-steel sm:aspect-auto sm:min-h-32">
              <CarSilhouetteIcon className="h-8 w-12 text-icon-secondary" />
            </div>
          )}
        </Link>

        {/* DETAILS */}
        <div className="min-w-0 flex-1 p-3 sm:p-4">
          <h3 className="font-display text-base font-semibold leading-snug text-card">
            <Link to={`/cars/${car._id}`} className="hover:text-brass-dark">
              {carTitle(car)}
            </Link>
          </h3>

          {location && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-ash">
              <MapPinIcon className="h-4 w-4 shrink-0 text-icon-secondary" />
              {location}
            </p>
          )}

          {(car.engineType || car.color || car.interiorColor) && (
            <dl className="mt-2 space-y-1 text-sm">
              {car.engineType && (
                <div className="flex items-baseline gap-2">
                  <dt className="shrink-0 text-ash">{t("specs.engine")}</dt>
                  <dd className="font-medium text-bone">{car.engineType}</dd>
                </div>
              )}
              {car.color && (
                <div className="flex items-baseline gap-2">
                  <dt className="shrink-0 text-ash">{t("specs.exterior")}</dt>
                  <dd className="font-medium text-bone">{car.color}</dd>
                </div>
              )}
              {car.interiorColor && (
                <div className="flex items-baseline gap-2">
                  <dt className="shrink-0 text-ash">{t("specs.interior")}</dt>
                  <dd className="font-medium text-bone">{car.interiorColor}</dd>
                </div>
              )}
            </dl>
          )}

          {(saleTime || car.lotNumber || car.auctionProvider) && (
            <div className="mt-2 space-y-1.5">
              {saleTime && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-bone">
                  <CalendarIcon className="h-3.5 w-3.5 text-icon-secondary" />
                  <span dir="ltr">{saleTime}</span>
                </p>
              )}
              {(car.lotNumber || car.auctionProvider) && (
                <div className="flex flex-wrap gap-2">
                  {car.lotNumber && (
                    <span className="chip-glass">
                      <HashIcon className="h-3.5 w-3.5 text-icon-secondary" />
                      {t("details.auctionLotNumber")}: {car.lotNumber}
                    </span>
                  )}
                  {car.auctionProvider && (
                    <span className="chip-glass">
                      {label("auctionProvider", car.auctionProvider)}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* PRICE / ACTION */}
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-card p-3 sm:w-52 sm:border-s sm:border-t-0 sm:p-4 lg:w-56">
          <div>
            <p className="text-xs text-ash">{t("details.estimatedTotal")}</p>
            <p className="font-mono text-lg font-semibold text-brass-dark">
              {formatPrice(total, "USD")}
            </p>
          </div>

          <div>
            <p className="text-xs text-ash">{t("details.remainingPrice")}</p>
            <p className="font-mono text-base font-semibold text-danger">
              {formatPrice(remaining, "USD")}
            </p>
          </div>

          {mileage && (
            <p className="flex items-center gap-1.5 text-sm text-bone">
              <GaugeIcon className="h-4 w-4 shrink-0 text-icon-secondary" />
              {mileage}
            </p>
          )}

          {car.vin && (
            <p className="flex items-center gap-1.5 text-sm text-bone">
              <span className="text-[10px] font-bold uppercase tracking-wider text-icon-secondary">
                VIN
              </span>
              <span className="ltr-isolate font-mono">{car.vin}</span>
            </p>
          )}

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <WhatsappIcon className="h-4 w-4 text-white" />
            {t("details.callForBidding")}
          </a>
        </div>
      </div>
    </article>
  );
};
