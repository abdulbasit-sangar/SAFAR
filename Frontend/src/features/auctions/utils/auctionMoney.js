// USA Auction Cars — integer-cents money formatting. Amounts are stored
// as integer cents (never floats); this is the ONLY place cents become a
// display string. Numbers use the single unambiguous convention
// (en-US grouping, Latin digits) like the rest of the app.
const formatNumber = (value) => new Intl.NumberFormat("en-US").format(value);

// cents (integer) -> "$1,234.56" / "1,234.56 USD". currency defaults USD.
export const formatCents = (cents, currency = "USD") => {
  if (cents === undefined || cents === null) return "—";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const amount = formatNumber(Math.floor(abs / 100));
  const frac = String(abs % 100).padStart(2, "0");
  const symbol = currency === "USD" ? "$" : `${currency} `;
  return `${sign}${symbol}${amount}.${frac}`;
};

// Whole dollars entered in a form -> integer cents. Returns null for
// empty/invalid input so the caller can leave the field unset.
export const dollarsToCents = (dollars) => {
  if (dollars === "" || dollars === null || dollars === undefined) return null;
  const num = Number(dollars);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
};

export const centsToDollars = (cents) => {
  if (cents === undefined || cents === null) return "";
  return String(Math.floor(cents / 100));
};
