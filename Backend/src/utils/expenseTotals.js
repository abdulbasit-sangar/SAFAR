// ─────────────────────────────────────────────────────────────────────────────
// Estimated-expense totals for USA Auction Cars listings (pure functions —
// no imports from the app, so they are unit-testable standalone and shared
// by createCarService / updateCarService / expenseConfig.service.js).
//
// TOTALS RULE (the one rule that must never drift):
//   totalCopart          = sum of ALL copart fields, INCLUDING winningBidPrice
//   totalUsaTransport    = sum of usaTransport fields
//   totalAfghanistan     = sum of afghanistan fields
//   totalOther           = otherExpenses
//   totalEstimatedCost   = totalCopart + totalUsaTransport + totalAfghanistan
//                          + totalOther
// The winning bid is counted EXACTLY ONCE — it lives inside totalCopart and
// is never added again at the top level. The server recomputes these totals
// on every create/update and stores them; client-sent totals are ignored.
// ─────────────────────────────────────────────────────────────────────────────
import {
  EXPENSE_GROUPS,
  BUYER_FEE_RULE as DEFAULT_BUYER_FEE_RULE,
} from "../constants/expenseDefaults.js";

// Coerce one expense value to a safe non-negative number: missing,
// non-numeric and negative inputs all become 0 (a negative fee is never a
// valid expense).
export const toExpenseAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
};

// Normalize a raw expenses payload into the full grouped shape (every field
// present as a non-negative number, expenseNotes as a string). Unknown
// fields are dropped — only the fields in EXPENSE_GROUPS survive.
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

export const EMPTY_EXPENSES = normalizeExpenses({});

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

// Copart buyer fee from the percentage rule: clamp(winningBid * pct, min,
// max). Returns 0 when there is no winning bid yet. The rule argument lets
// the DB-backed ExpenseConfig override the code defaults.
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
