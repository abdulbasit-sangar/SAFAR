// USA Auction Cars   pure frontend helpers: integer-cents formatting and
// auction date/countdown math. No DOM, no i18n import.
import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCents,
  dollarsToCents,
  centsToDollars,
} from "../src/features/auctions/utils/auctionMoney.js";
import {
  timeRemaining,
  isAuctionUpcoming,
  isAuctionPast,
  formatAuctionDate,
} from "../src/features/auctions/utils/auctionDates.js";

test("formatCents renders integer cents without float rounding", () => {
  assert.equal(formatCents(20000), "$200.00");
  assert.equal(formatCents(123456), "$1,234.56");
  assert.equal(formatCents(5), "$0.05");
  assert.equal(formatCents(0), "$0.00");
  assert.equal(formatCents(null), " ");
  assert.equal(formatCents(undefined), " ");
  assert.equal(formatCents(123456, "EUR"), "EUR 1,234.56");
});

test("dollarsToCents / centsToDollars round-trip whole dollars", () => {
  assert.equal(dollarsToCents("200"), 20000);
  assert.equal(dollarsToCents(""), null);
  assert.equal(dollarsToCents(null), null);
  assert.equal(dollarsToCents("-5"), null);
  assert.equal(dollarsToCents("abc"), null);
  assert.equal(centsToDollars(20000), "200");
  assert.equal(centsToDollars(null), "");
});

test("timeRemaining breaks a future auction into days/hours/minutes/seconds", () => {
  const now = Date.parse("2026-11-20T12:00:00Z");
  const at = new Date(
    now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000,
  ).toISOString();
  assert.deepEqual(timeRemaining(at, now), {
    days: 2,
    hours: 3,
    minutes: 4,
    seconds: 5,
  });
  assert.equal(timeRemaining(new Date(now - 1000).toISOString(), now), null);
  assert.equal(timeRemaining(null, now), null);
  assert.equal(timeRemaining(undefined, now), null);
});

test("auction upcoming/past classification follows the auction date", () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const past = new Date(Date.now() - 60_000).toISOString();
  assert.equal(isAuctionUpcoming({ auctionAt: future }), true);
  assert.equal(isAuctionUpcoming({ auctionAt: past }), false);
  assert.equal(isAuctionUpcoming({}), false);
  assert.equal(isAuctionPast({ auctionAt: past }), true);
  assert.equal(isAuctionPast({ auctionAt: future }), false);
  assert.equal(isAuctionPast({ auctionStatus: "ended" }), true);
});

test("formatAuctionDate renders in the auction timezone, not the viewer zone", () => {
  const formatted = formatAuctionDate(
    "2026-11-20T15:00:00Z",
    "America/New_York",
    "en-US",
  );
  assert.match(formatted, /Nov 20, 2026/);
  assert.match(formatted, /10:00/); // 15:00 UTC = 10:00 EST
  assert.equal(formatAuctionDate(null), null);
  assert.equal(formatAuctionDate("not-a-date"), null);
});
