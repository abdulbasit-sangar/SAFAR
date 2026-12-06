import mongoose from "mongoose";

// ─── ExpenseConfig — centrally configurable default expense values ──────────
// A single document (unique key "default") holding the global defaults for
// USA Auction Cars estimated expenses, plus the buyer-fee rule. The code
// defaults in constants/expenseDefaults.js are the fallback; whatever is
// stored here wins (merged over the code defaults — see
// services/expenseConfig.service.js). An admin edits this through
// PUT /api/cars/admin/expense-config (superadmin only); per-listing
// overrides are stored on the Car itself and never touch this document.
const expenseConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "default",
    },
    // Same grouped shape as Car.expenses (minus expenseNotes, which is
    // per-listing text, not a default). Partial: any field may be omitted
    // and the code default fills in.
    defaults: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // { type: "percentage", percentage, minAmount, maxAmount } — mirrors
    // BUYER_FEE_RULE in constants/expenseDefaults.js.
    buyerFeeRule: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true },
);

const ExpenseConfig = mongoose.model("ExpenseConfig", expenseConfigSchema);

export default ExpenseConfig;
