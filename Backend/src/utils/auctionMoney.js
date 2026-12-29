// USA Auction Cars   pure integer-cents money helpers + small pure
// decision functions. No floats anywhere: every amount is an integer
// number of minor units (cents) plus a currency string. These functions
// are pure (no DB, no I/O) so they are unit-tested directly.
import crypto from "node:crypto";
import { getSafarServiceFee } from "../constants/auction.constants.js";

export const assertNonNegativeIntegerCents = (value, label = "amount") => {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer number of cents`);
  }
  return value;
};

// Sum of quotation line amounts (integer cents). Throws on any bad line so
// a malformed quotation can never produce a silent wrong total.
export const sumLineCents = (lines = []) => {
  let total = 0;
  for (const line of lines) {
    assertNonNegativeIntegerCents(line?.amountCents, "line amountCents");
    total += line.amountCents;
  }
  return total;
};

export const computeQuotationTotal = (lines = []) => sumLineCents(lines);

// "123456" cents -> "1234.56" (string, integer division only   no floats).
export const toDisplay = (cents) => {
  assertNonNegativeIntegerCents(cents, "amount");
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole}.${frac}`;
};

// Every quotation line carrying the SAFAR fee must equal the configured
// fee exactly. Returns the configured fee for convenience.
export const validateSafarFeeLines = (lines = []) => {
  const fee = getSafarServiceFee();
  for (const line of lines) {
    if (
      line?.category === "safar_service_fee" &&
      line.amountCents !== fee.amountCents
    ) {
      throw new Error(
        `SAFAR service fee line must equal the configured fee (${fee.amountCents} ${fee.currency})`,
      );
    }
  }
  return fee;
};

// Pure bid rule: a bid may be recorded only against an approved,
// non-expired, non-superseded quotation, and never above the approved max.
export const canPlaceBid = ({
  quotationStatus,
  validUntil,
  bidCents,
  approvedMaxBidCents,
}) => {
  if (quotationStatus !== "approved") {
    return { ok: false, reason: "quotation_not_approved" };
  }
  if (validUntil && new Date(validUntil).getTime() < Date.now()) {
    return { ok: false, reason: "quotation_expired" };
  }
  if (!Number.isInteger(bidCents) || bidCents < 0) {
    return { ok: false, reason: "invalid_bid_amount" };
  }
  if (Number.isInteger(approvedMaxBidCents) && bidCents > approvedMaxBidCents) {
    return { ok: false, reason: "bid_exceeds_approved_max" };
  }
  return { ok: true };
};

// Public VIN masking: only the last 4 characters are ever shown publicly.
export const vinLast4 = (vin) => {
  if (typeof vin !== "string" || vin.trim().length < 4) return null;
  return vin.trim().slice(-4).toUpperCase();
};

// Stable request hash for guest-request idempotency (same shape idea as
// hashListingRequest, but over the request body only   no files involved).
export const hashAuctionRequest = (fields = {}) => {
  const stable = (value) => {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === "object") {
      return Object.keys(value)
        .sort()
        .reduce((acc, key) => {
          acc[key] = stable(value[key]);
          return acc;
        }, {});
    }
    return value;
  };
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(stable(fields)))
    .digest("hex");
};
