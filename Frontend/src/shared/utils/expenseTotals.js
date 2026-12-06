// Estimated-expense totals for USA Auction Cars listings (pure functions —
// no imports, so they are unit-testable standalone and shared by the form,
// the create page and the details page).
//
// TOTALS RULE (must match Backend/src/utils/expenseTotals.js exactly):
//   totalCopart        = sum of ALL copart fields, INCLUDING winningBidPrice
//   totalUsaTransport  = sum of usaTransport fields
//   totalAfghanistan   = sum of afghanistan fields
//   totalOther         = otherExpenses
//   totalEstimatedCost = totalCopart + totalUsaTransport + totalAfghanistan
//                        + totalOther
// The winning bid is counted EXACTLY ONCE — it lives inside totalCopart
// and is never added again at the top level. The server recomputes these
// totals on every create/update and stores them; the client never sends
// expenseTotals.

// Group key → the expense fields in that group, in display order. Mirrors
// Backend/src/constants/expenseDefaults.js EXPENSE_GROUPS.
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

// Coerce one expense value to a safe non-negative number: missing,
// non-numeric and negative inputs all become 0 (a negative fee is never a
// valid expense).
export const toExpenseAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
};

// Normalize a raw expenses payload into the full grouped shape (every
// field present as a non-negative number, expenseNotes as a string).
// Unknown fields are dropped — only the fields in EXPENSE_GROUPS survive.
export const normalizeExpenses = (expenses = {}) => {
  const source = expenses && typeof expenses === "object" ? expenses : {};
  const normalized = {};
  for (const [group, fields] of Object.entries(EXPENSE_GROUPS)) {
    normalized[group] = {};
    const groupSource =
      source[group] && typeof source[group] === "object" ? source[group] : {};
    for (const field of fields) {
      normalized[group][field] = toExpenseAmount(groupSource[field]);
    }
  }
  normalized.expenseNotes =
    typeof source.expenseNotes === "string" ? source.expenseNotes : "";
  return normalized;
};

// Every expense field at zero, no notes. Fresh object on every call —
// never share references between form state and defaults.
export const EMPTY_EXPENSES = () => normalizeExpenses({});

const sumGroup = (groupExpenses = {}) =>
  Object.values(groupExpenses).reduce(
    (sum, value) => sum + toExpenseAmount(value),
    0,
  );

export const computeExpenseTotals = (expenses = {}) => {
  const normalized = normalizeExpenses(expenses);
  const totalCopart = sumGroup(normalized.copart);
  const totalUsaTransport = sumGroup(normalized.usaTransport);
  const totalAfghanistan = sumGroup(normalized.afghanistan);
  const totalOther = sumGroup(normalized.other);
  return {
    totalCopart,
    totalUsaTransport,
    totalAfghanistan,
    totalOther,
    // Winning bid counted exactly once: it is inside totalCopart already.
    totalEstimatedCost:
      totalCopart + totalUsaTransport + totalAfghanistan + totalOther,
  };
};

// Display total for a USA Auction Cars listing: the server-stored total
// when present (the server recomputes it on every create/update), otherwise
// computed from the stored expenses — the same rule, so list cards (which
// only get the stored totals) and the details page (which recomputes the
// per-group subtotals) can never disagree.
export const usaEstimatedTotal = (car = {}) => {
  const stored = car?.expenseTotals?.totalEstimatedCost;
  if (Number.isFinite(stored)) return stored;
  return computeExpenseTotals(car?.expenses ?? {}).totalEstimatedCost;
};

export const DEFAULT_BUYER_FEE_RULE = {
  type: "percentage",
  percentage: 10,
  minAmount: 25,
  maxAmount: 800,
};

// Copart buyer fee from the percentage rule: clamp(winningBid * pct, min,
// max). Returns 0 when there is no winning bid yet. Mirrors the backend
// rule in Backend/src/utils/expenseTotals.js.
export const computeBuyerFee = (
  winningBid,
  rule = DEFAULT_BUYER_FEE_RULE,
) => {
  const bid = toExpenseAmount(winningBid);
  if (bid === 0) return 0;
  const percentage = Number(rule?.percentage);
  const min = Number(rule?.minAmount);
  const max = Number(rule?.maxAmount);
  if (!Number.isFinite(percentage) || percentage <= 0) return 0;
  const raw = (bid * percentage) / 100;
  const floored = Number.isFinite(min) ? Math.max(raw, min) : raw;
  return Number.isFinite(max) ? Math.min(floored, max) : floored;
};
