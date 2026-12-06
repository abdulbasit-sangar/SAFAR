import test from "node:test";
import assert from "node:assert/strict";
import {
  formatSaleTime,
  kabulWallTimeToUtcIso,
  utcIsoToKabulWallTime,
} from "./saleTime.js";

test("formatSaleTime renders the exact English Kabul format", () => {
  assert.equal(
    formatSaleTime("2026-11-24T17:00:00Z"),
    "Tue. Nov 24, 2026 09:30 PM GMT+4:30",
  );
});

test("formatSaleTime handles offsets and midnight/AM hours", () => {
  // 00:30 UTC is 05:00 in Kabul, same day.
  assert.equal(
    formatSaleTime("2026-11-24T00:30:00Z"),
    "Tue. Nov 24, 2026 05:00 AM GMT+4:30",
  );
  // 19:30 UTC crosses into the next Kabul day.
  assert.equal(
    formatSaleTime("2026-11-24T19:30:00Z"),
    "Wed. Nov 25, 2026 12:00 AM GMT+4:30",
  );
});

test("formatSaleTime returns empty string for falsy/invalid input", () => {
  assert.equal(formatSaleTime(""), "");
  assert.equal(formatSaleTime(null), "");
  assert.equal(formatSaleTime(undefined), "");
  assert.equal(formatSaleTime("not a date"), "");
  assert.equal(formatSaleTime("2026-13-40T99:99:99Z"), "");
});

test("kabulWallTimeToUtcIso subtracts the fixed 4h30m offset", () => {
  assert.equal(
    kabulWallTimeToUtcIso("2026-11-24T21:30"),
    "2026-11-24T17:00:00.000Z",
  );
  // Wall time before 04:30 rolls back to the previous UTC day.
  assert.equal(
    kabulWallTimeToUtcIso("2026-11-24T02:00"),
    "2026-11-23T21:30:00.000Z",
  );
});

test("kabulWallTimeToUtcIso returns empty string for falsy/invalid input", () => {
  assert.equal(kabulWallTimeToUtcIso(""), "");
  assert.equal(kabulWallTimeToUtcIso(null), "");
  assert.equal(kabulWallTimeToUtcIso("2026-11-24"), "");
  assert.equal(kabulWallTimeToUtcIso("2026-02-30T10:00"), "");
  assert.equal(kabulWallTimeToUtcIso("2026-11-24T25:00"), "");
});

test("utcIsoToKabulWallTime adds the fixed 4h30m offset", () => {
  assert.equal(
    utcIsoToKabulWallTime("2026-11-24T17:00:00Z"),
    "2026-11-24T21:30",
  );
  assert.equal(
    utcIsoToKabulWallTime("2026-11-24T19:30:00.000Z"),
    "2026-11-25T00:00",
  );
});

test("utcIsoToKabulWallTime returns empty string for falsy/invalid input", () => {
  assert.equal(utcIsoToKabulWallTime(""), "");
  assert.equal(utcIsoToKabulWallTime(null), "");
  assert.equal(utcIsoToKabulWallTime("garbage"), "");
});

test("wall time round-trips through UTC and back", () => {
  const wall = "2026-11-24T21:30";
  assert.equal(utcIsoToKabulWallTime(kabulWallTimeToUtcIso(wall)), wall);
  const iso = "2026-11-24T17:00:00.000Z";
  assert.equal(kabulWallTimeToUtcIso(utcIsoToKabulWallTime(iso)), iso);
});
