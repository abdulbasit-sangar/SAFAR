import test from "node:test";
import assert from "node:assert/strict";
import {
  EXPENSE_GROUPS,
  EMPTY_EXPENSES,
  computeExpenseTotals,
  computeBuyerFee,
  normalizeExpenses,
  usaEstimatedTotal,
} from "./expenseTotals.js";

test("winning bid is counted exactly once — inside totalCopart only", () => {
  const totals = computeExpenseTotals({
    copart: { winningBidPrice: 5000, buyerFee: 500 },
    usaTransport: { oceanShippingFee: 1200 },
    afghanistan: { customsDuty: 800 },
    other: { otherExpenses: 100 },
  });
  assert.equal(totals.totalCopart, 5500);
  assert.equal(totals.totalUsaTransport, 1200);
  assert.equal(totals.totalAfghanistan, 800);
  assert.equal(totals.totalOther, 100);
  assert.equal(totals.totalEstimatedCost, 7600);
});

test("empty and zero expenses total zero", () => {
  assert.deepEqual(computeExpenseTotals({}), {
    totalCopart: 0,
    totalUsaTransport: 0,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 0,
  });
  assert.deepEqual(computeExpenseTotals(EMPTY_EXPENSES()), {
    totalCopart: 0,
    totalUsaTransport: 0,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 0,
  });
});

test("missing, non-numeric and negative amounts count as zero", () => {
  const totals = computeExpenseTotals({
    copart: { winningBidPrice: "4000", buyerFee: -50, gateFee: "abc" },
    usaTransport: { loadingFee: null },
  });
  assert.equal(totals.totalCopart, 4000);
  assert.equal(totals.totalUsaTransport, 0);
  assert.equal(totals.totalEstimatedCost, 4000);
});

test("buyer fee clamps to the min, the max, and the middle", () => {
  // 10% of 100 is 10 → clamped up to the 25 minimum.
  assert.equal(computeBuyerFee(100), 25);
  // 10% of 2000 is 200 → inside the clamp, passed through.
  assert.equal(computeBuyerFee(2000), 200);
  // 10% of 20000 is 2000 → clamped down to the 800 maximum.
  assert.equal(computeBuyerFee(20000), 800);
  // No bid (or a zero bid) means no buyer fee yet.
  assert.equal(computeBuyerFee(0), 0);
  assert.equal(computeBuyerFee(undefined), 0);
  assert.equal(computeBuyerFee(null), 0);
});

test("buyer fee honours a custom rule", () => {
  assert.equal(
    computeBuyerFee(1000, {
      type: "percentage",
      percentage: 5,
      minAmount: 10,
      maxAmount: 100,
    }),
    50,
  );
});

test("EMPTY_EXPENSES returns a fresh full shape every time", () => {
  const a = EMPTY_EXPENSES();
  const b = EMPTY_EXPENSES();
  assert.notEqual(a, b);
  assert.notEqual(a.copart, b.copart);
  assert.deepEqual(Object.keys(a).sort(), [
    "afghanistan",
    "copart",
    "expenseNotes",
    "other",
    "usaTransport",
  ]);
  assert.equal(a.expenseNotes, "");
  assert.equal(a.copart.winningBidPrice, 0);
  assert.equal(a.other.otherExpenses, 0);
});

test("normalizeExpenses drops unknown fields and keeps notes", () => {
  const normalized = normalizeExpenses({
    copart: { winningBidPrice: 3000, madeUp: 99 },
    expenseNotes: "Paid in cash",
    unknownGroup: { x: 1 },
  });
  assert.equal(normalized.copart.winningBidPrice, 3000);
  assert.equal("madeUp" in normalized.copart, false);
  assert.equal("unknownGroup" in normalized, false);
  assert.equal(normalized.expenseNotes, "Paid in cash");
});

test("EXPENSE_GROUPS lists every field once", () => {
  const all = Object.values(EXPENSE_GROUPS).flat();
  assert.equal(all.length, 18);
  assert.equal(new Set(all).size, 18);
});

test("usaEstimatedTotal prefers the server-stored total over the expenses", () => {
  // Stored 7600 vs expenses that only sum to 100: the stored total wins.
  assert.equal(
    usaEstimatedTotal({
      expenses: { other: { otherExpenses: 100 } },
      expenseTotals: { totalEstimatedCost: 7600 },
    }),
    7600,
  );
});

test("usaEstimatedTotal falls back to computing from expenses when nothing is stored", () => {
  assert.equal(
    usaEstimatedTotal({
      expenses: {
        copart: { winningBidPrice: 5000, buyerFee: 500 },
        usaTransport: { oceanShippingFee: 1200 },
        afghanistan: { customsDuty: 800 },
        other: { otherExpenses: 100 },
      },
    }),
    7600,
  );
  assert.equal(usaEstimatedTotal({}), 0);
  assert.equal(usaEstimatedTotal(), 0);
});

test("usaEstimatedTotal trusts a stored zero (server is authoritative)", () => {
  assert.equal(
    usaEstimatedTotal({
      expenses: { other: { otherExpenses: 100 } },
      expenseTotals: { totalEstimatedCost: 0 },
    }),
    0,
  );
});
