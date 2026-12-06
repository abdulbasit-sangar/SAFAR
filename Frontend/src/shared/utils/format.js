/**
 * CURRENCY_SYMBOLS — mirrors Backend/src/constants/car.constants.js
 * (CURRENCIES). Kept as a small static map on the frontend rather than
 * fetched, since it's used in `formatPrice`, a plain utility function that
 * runs everywhere (cards, details, admin tables) without guaranteed access
 * to the async `/cars/options` response.
 */
import i18n from "../../i18n/index.js";
import { intlLocale, isRtlLanguage, NUMBER_LOCALE } from "../../i18n/config.js";
import { translateOption } from "../../i18n/optionLabels.js";
import { LOCATION_USA_AUCTION } from "../constants/locations.js";

// Sale-time formatting lives in saleTime.js (pure, no i18n dependency —
// it always renders in English). Re-exported here so call sites that
// already import from format.js can use it without a second import.
export { formatSaleTime } from "./saleTime.js";

// Locale-aware formatting (see i18n/config.js): dates follow the active
// language with the Gregorian calendar; numbers use one unambiguous
// convention everywhere. Reads the active language at call time; components
// that call these re-render on language change through useTranslation.
export const formatNumber = (value) =>
  new Intl.NumberFormat(NUMBER_LOCALE).format(value);

// Left-to-right isolate: keeps "12,000 AED" / "85,000 km" in reading order
// inside right-to-left sentences. Only applied under RTL so English output is
// byte-for-byte unchanged.
export const isolateLtr = (text) =>
  isRtlLanguage(i18n.language) ? `\u2066${text}\u2069` : text;

const CURRENCY_SYMBOLS = {
  USD: "$",
  EUR: "€",
  AED: "AED",
  AFN: "AFN",
};

/**
 * formatPrice — renders a car price with its currency, reusably, everywhere
 * a price is shown (cards, featured/sponsored, details, search, similar,
 * admin listings). Price is always a plain Number in the database — this
 * is the ONLY place formatting happens, never stored as a formatted string.
 */
export const formatPrice = (price, currency = "USD") => {
  if (price === undefined || price === null) return "—";
  const amount = formatNumber(price);
  const symbol = CURRENCY_SYMBOLS[currency] || currency || "";
  return isolateLtr(symbol ? `${amount} ${symbol}` : amount);
};

/**
 * formatMileage — reusable everywhere mileage is shown. Unit is stored
 * separately from the numeric value (Car.mileageUnit) — never baked into
 * the number itself — so this is the only place "85,000 km" vs
 * "52,000 mi" text is assembled.
 */
export const formatMileage = (mileage, unit = "km") => {
  if (mileage === undefined || mileage === null) return null;
  const label = unit === "miles" ? "mi" : "km";
  return isolateLtr(`${formatNumber(mileage)} ${label}`);
};

/**
 * Returns the first image URL for a car, or null if it has none.
 * Car.images is [{ url, public_id }], per car.model.js.
 */
export const getPrimaryImage = (car) => car?.images?.[0]?.url || null;

/** Number of images a car has — used by the camera-count badge on CarCard. */
export const imageCount = (car) => car?.images?.length || 0;

export const carTitle = (car) =>
  car?.title || [car?.brand, car?.model, car?.year].filter(Boolean).join(" ");

// City is free text entered with the listing (kept as written); the province
// is one of the backend's fixed values, so its label is translated.
export const carLocation = (car) =>
  [car?.city, translateOption("province", car?.province)]
    .filter(Boolean)
    .join(isRtlLanguage(i18n.language) ? "، " : ", ");

// Public location: USA Auction Cars listings show the address entered with
// the listing, or "USA" when none was entered — the province label ("USA
// Auction Cars") must never appear as a location on a public surface.
// Every other listing keeps carLocation exactly. carLocation itself is
// unchanged: the admin row still shows the province.
export const publicCarLocation = (car) => {
  if (car?.province === LOCATION_USA_AUCTION) {
    const address =
      typeof car?.address === "string" ? car.address.trim() : "";
    return address || "USA";
  }
  return carLocation(car);
};

export const formatDate = (dateValue) => {
  if (!dateValue) return null;
  try {
    return new Intl.DateTimeFormat(intlLocale(i18n.language), {
      year: "numeric",
      month: "long",
    }).format(new Date(dateValue));
  } catch {
    return null;
  }
};

/** Generic locale-aware date formatter (Gregorian, Latin digits). */
export const formatDateTime = (value, options = { dateStyle: "medium" }) => {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat(intlLocale(i18n.language), options).format(
      new Date(value),
    );
  } catch {
    return "";
  }
};
