// ─────────────────────────────────────────────────────────────────────────────
// Estimated-expense defaults for USA Auction Cars listings.
//
// These are EDITABLE STARTING-POINT defaults, NOT guaranteed prices. Copart
// fees, shipping rates, customs duty and every other amount vary by
// auction, vehicle, route and date — an admin must review and override
// them per listing. The defaults live here in code so the feature works
// with no database setup; an admin can override them centrally without a
// deploy by upserting the single ExpenseConfig document (key "default")
// via PUT /api/cars/admin/expense-config — see
// services/expenseConfig.service.js getEffectiveExpenseDefaults(), which
// merges the DB config over these code defaults. Overrides on one listing
// never touch the global defaults or other listings.
// ─────────────────────────────────────────────────────────────────────────────

export const EXPENSE_GROUPS = {
  copart: [
    "winningBidPrice",
    "buyerFee",
    "virtualBidFee",
    "gateFee",
    "environmentalFee",
    "titleMailingFee",
  ],
  usaTransport: [
    "inlandTransportation",
    "loadingFee",
    "exportDocumentationFee",
    "portHandlingFee",
    "oceanShippingFee",
    "marineInsurance",
  ],
  afghanistan: [
    "destinationPortCharges",
    "transitTransportation",
    "customsDuty",
    "customsClearanceFee",
    "transportationWithinAfghanistan",
  ],
  other: ["otherExpenses"],
};

// All amounts in USD. winningBidPrice and buyerFee default to 0: the bid is
// different for every vehicle, and the buyer fee is derived from it (see
// BUYER_FEE_RULE below), so neither has a meaningful fixed default.
export const DEFAULT_EXPENSES = {
  copart: {
    winningBidPrice: 0,
    buyerFee: 0,
    virtualBidFee: 0,
    gateFee: 0,
    environmentalFee: 0,
    titleMailingFee: 0,
  },
  usaTransport: {
    inlandTransportation: 0,
    loadingFee: 0,
    exportDocumentationFee: 0,
    portHandlingFee: 0,
    oceanShippingFee: 0,
    marineInsurance: 0,
  },
  afghanistan: {
    destinationPortCharges: 0,
    transitTransportation: 0,
    customsDuty: 0,
    customsClearanceFee: 0,
    transportationWithinAfghanistan: 0,
  },
  other: {
    otherExpenses: 0,
  },
};

// Copart buyer fee rule — percentage-based, clamped. The fee is NOT a fixed
// amount: it scales with the winning bid, with a floor and a cap. The
// percentages and bounds below are starting-point defaults (same caveat as
// above — Copart's real fee schedule varies by auction type, bidding
// method and sale price), and can be changed centrally through the
// ExpenseConfig document. When the exact fee cannot be derived, the admin
// enters it manually — nothing here forces an automatic value onto a
// listing.
export const BUYER_FEE_RULE = {
  type: "percentage",
  percentage: 10,
  minAmount: 25,
  maxAmount: 800,
};
