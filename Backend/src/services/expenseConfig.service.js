// ─────────────────────────────────────────────────────────────────────────────
// ExpenseConfig service   the effective defaults for USA Auction Cars
// estimated expenses.
//
// Precedence: DB config (key "default") merged over the code defaults in
// constants/expenseDefaults.js. A missing document, a missing group or a
// missing field all fall back to the code default, so the feature works
// with no setup and a partial config can never break the form. Per-listing
// overrides live on the Car and never write back here.
// ─────────────────────────────────────────────────────────────────────────────
import ExpenseConfig from "../models/expenseConfig.model.js";
import {
  DEFAULT_EXPENSES,
  BUYER_FEE_RULE,
  EXPENSE_GROUPS,
} from "../constants/expenseDefaults.js";
import { toExpenseAmount } from "../utils/expenseTotals.js";
import { ApiError } from "../utils/apiHelpers.js";

const mergeDefaults = (stored = {}) => {
  const merged = {};
  for (const [group, fields] of Object.entries(EXPENSE_GROUPS)) {
    merged[group] = {};
    const storedGroup =
      stored[group] && typeof stored[group] === "object" ? stored[group] : {};
    for (const field of fields) {
      const value = storedGroup[field];
      merged[group][field] =
        value === undefined || value === null
          ? DEFAULT_EXPENSES[group][field]
          : toExpenseAmount(value);
    }
  }
  return merged;
};

const mergeBuyerFeeRule = (stored = {}) => {
  if (!stored || typeof stored !== "object") return { ...BUYER_FEE_RULE };
  const percentage = Number(stored.percentage);
  const minAmount = Number(stored.minAmount);
  const maxAmount = Number(stored.maxAmount);
  return {
    type: stored.type === "percentage" ? "percentage" : BUYER_FEE_RULE.type,
    percentage: Number.isFinite(percentage)
      ? percentage
      : BUYER_FEE_RULE.percentage,
    minAmount: Number.isFinite(minAmount)
      ? minAmount
      : BUYER_FEE_RULE.minAmount,
    maxAmount: Number.isFinite(maxAmount)
      ? maxAmount
      : BUYER_FEE_RULE.maxAmount,
  };
};

export const getEffectiveExpenseDefaults = async () => {
  const config = await ExpenseConfig.findOne({ key: "default" }).lean();
  return {
    defaults: mergeDefaults(config?.defaults),
    buyerFeeRule: mergeBuyerFeeRule(config?.buyerFeeRule),
  };
};

// Upsert the single "default" config document. Accepts partial groups
// only the fields actually sent are stored, so an update can never wipe a
// field the admin did not touch. Unknown expense fields are dropped by
// normalizeExpenses before storage.
export const upsertExpenseConfig = async (payload = {}) => {
  const { defaults, buyerFeeRule } = payload || {};
  if (
    (defaults === undefined || defaults === null) &&
    (buyerFeeRule === undefined || buyerFeeRule === null)
  ) {
    throw new ApiError(400, "Provide defaults or buyerFeeRule to update");
  }

  const update = {};
  if (defaults && typeof defaults === "object") {
    // Partial-safe: only the fields actually sent are written (dot-notation
    // $set), so an update can never wipe a field the admin did not touch.
    // Unknown fields are dropped   only EXPENSE_GROUPS fields survive.
    for (const [group, fields] of Object.entries(EXPENSE_GROUPS)) {
      const groupPayload =
        defaults[group] && typeof defaults[group] === "object"
          ? defaults[group]
          : null;
      if (!groupPayload) continue;
      for (const field of fields) {
        if (groupPayload[field] === undefined || groupPayload[field] === null)
          continue;
        update[`defaults.${group}.${field}`] = toExpenseAmount(
          groupPayload[field],
        );
      }
    }
  }
  if (buyerFeeRule && typeof buyerFeeRule === "object") {
    update.buyerFeeRule = mergeBuyerFeeRule(buyerFeeRule);
  }

  const config = await ExpenseConfig.findOneAndUpdate(
    { key: "default" },
    { $set: update },
    { new: true, upsert: true, runValidators: true },
  ).lean();

  return {
    defaults: mergeDefaults(config.defaults),
    buyerFeeRule: mergeBuyerFeeRule(config.buyerFeeRule),
  };
};
