// USA Auction Cars   single source of truth for auction enums, status
// transitions, sort options and the SAFAR service fee.
//
// DESIGN DECISIONS (owner's §18 questions were unanswered at build time;
// these are safe defaults, not final policy   see the module docblock in
// auction.service.js for the full list):
//  - Guests may submit requests without an account (no customer accounts
//    exist; favorites are deviceId-based, same pattern).
//  - Quotation currency is USD only in this phase; FX fields exist but
//    stay null unless an admin supplies rate + source + timestamp.
//  - No payment processing, no notifications, no Copart/IAAI scraping or
//    automated bidding. Vehicles are entered manually by admins; images
//    are admin-uploaded authorized images only, never scraped.
//  - VIN is admin-only. Public responses return only the last 4 digits.
//  - SAFAR service fee: configurable via env, default USD 200 (20000
//    cents). It is a quotation line item (category "safar_service_fee"),
//    never auto-marked paid, and its amount must equal the configured fee.
import process from "node:process";

export const AUCTION_PROVIDERS = ["copart", "iaai", "other"];

export const AUCTION_STATUSES = [
  "upcoming",
  "live",
  "ended",
  "postponed",
  "cancelled",
  "unknown",
];

export const PUBLICATION_STATUSES = [
  "draft",
  "published",
  "hidden",
  "archived",
];

// Publication transitions an admin may request. "draft" is only reached by
// creating a vehicle; archive is terminal for the public listing (a vehicle
// can be re-published from "hidden", not from "archived"   archived means
// the record is kept for history only).
export const PUBLICATION_TRANSITIONS = {
  draft: ["published", "hidden", "archived"],
  published: ["hidden", "archived"],
  hidden: ["published", "archived"],
  archived: [],
};

export const REQUEST_STATUSES = [
  "submitted",
  "under_review",
  "more_info_required",
  "quotation_in_preparation",
  "quotation_sent",
  "awaiting_customer_approval",
  "approved_by_customer",
  "rejected",
  "cancelled",
  "expired",
  "closed",
];

// Server-side request status machine. "rejected", "cancelled" and "expired"
// are terminal; "closed" is terminal once the shipment/delivery work is
// done. Nothing may move backwards out of an approval.
export const REQUEST_TRANSITIONS = {
  submitted: ["under_review", "more_info_required", "cancelled", "rejected"],
  under_review: [
    "more_info_required",
    "quotation_in_preparation",
    "cancelled",
    "rejected",
  ],
  more_info_required: ["under_review", "cancelled", "rejected"],
  quotation_in_preparation: ["quotation_sent", "cancelled", "rejected"],
  quotation_sent: [
    "awaiting_customer_approval",
    "quotation_in_preparation",
    "cancelled",
    "rejected",
  ],
  awaiting_customer_approval: [
    "approved_by_customer",
    "rejected",
    "quotation_in_preparation",
    "cancelled",
    "expired",
  ],
  approved_by_customer: ["closed", "cancelled"],
  rejected: [],
  cancelled: [],
  expired: ["quotation_in_preparation", "cancelled"],
  closed: [],
};

export const QUOTATION_STATUSES = [
  "draft",
  "sent",
  "approved",
  "rejected",
  "expired",
  "superseded",
];

export const QUOTATION_LINE_CATEGORIES = [
  "vehicle_price",
  "auction_fee",
  "buyer_fee",
  "transport_us",
  "shipping",
  "customs",
  "safar_service_fee",
  "other",
];

export const BID_RESULTS = ["pending", "won", "lost", "cancelled", "no_bid"];

export const SHIPMENT_MILESTONE_STATUSES = [
  "pending",
  "in_progress",
  "completed",
  "cancelled",
];

export const CONTACT_METHODS = ["phone", "whatsapp", "email"];

export const RUN_AND_DRIVE = ["yes", "no", "unknown"];
export const KEYS_STATUS = ["yes", "no", "unknown"];
export const MILEAGE_UNITS = ["km", "miles"];

export const MAX_AUCTION_IMAGES = 20;

// ─── SAFAR service fee (integer minor units   never floats) ────────────────
// Read once at import from env so the value lives in exactly one place.
// The fee is enforced in auction.service.js: any quotation line with
// category "safar_service_fee" must equal this amount.
const readFeeCents = () => {
  const raw = Number(process.env.AUCTION_SERVICE_FEE_CENTS);
  return Number.isInteger(raw) && raw >= 0 ? raw : 20000; // default USD 200
};

export const getSafarServiceFee = () => ({
  amountCents: readFeeCents(),
  currency: process.env.AUCTION_SERVICE_FEE_CURRENCY || "USD",
  policyVersion:
    process.env.AUCTION_SERVICE_FEE_POLICY_VERSION || "2026-11-20-v1",
});

// Sort map   every sort ends with an _id tie-breaker (same rule as
// car.service.js) so equal values keep a deterministic order.
export const AUCTION_SORT_MAP = {
  upcoming: { auctionAt: 1, _id: 1 },
  newest: { createdAt: -1, _id: -1 },
  price_asc: { currentBidCents: 1, _id: 1 },
  price_desc: { currentBidCents: -1, _id: -1 },
  auction_date: { auctionAt: 1, _id: 1 },
};

export const AUCTION_SORT_KEYS = Object.keys(AUCTION_SORT_MAP);

export const PUBLIC_AUCTION_SORT_KEYS = [
  "upcoming",
  "newest",
  "price_asc",
  "price_desc",
];

// A request from the same phone for the same vehicle inside this window is
// treated as a duplicate and returns the existing request (200) instead of
// creating a second one.
export const REQUEST_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;
