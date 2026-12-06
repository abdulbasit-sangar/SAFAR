// Sale-time helpers for USA Auction Cars listings.
//
// The sale time is stored on the Car as a UTC ISO string, but admins enter
// it as Kabul wall time (datetime-local inputs carry no timezone) and
// buyers always see it in Kabul time. Kabul is a fixed UTC+4:30 with no
// DST, so the conversions below are plain arithmetic on the UTC timestamp
// — never `new Date(value)`, which would read the wall time in the
// browser's own timezone.
//
// Pure functions with no i18n dependency, so they are unit-testable
// standalone. formatSaleTime always renders in English (en-US) regardless
// of the active UI language: the "Tue. Nov 24, 2026 09:30 PM GMT+4:30"
// format is a fixed display format, not a translated sentence.

const KABUL_OFFSET_MS = (4 * 60 + 30) * 60 * 1000;

const pad = (n) => String(n).padStart(2, "0");

const WALL_TIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

const isValidDateParts = (year, month, day, hour, minute, second = 0) => {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
};

/**
 * "2026-11-24T17:00:00Z" → "Tue. Nov 24, 2026 09:30 PM GMT+4:30".
 * Returns "" for falsy/invalid input.
 */
export const formatSaleTime = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kabul",
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZoneName: "shortOffset",
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
    return `${get("weekday")}. ${get("month")} ${get("day")}, ${get("year")} ${get("hour")}:${get("minute")} ${get("dayPeriod")} ${get("timeZoneName")}`;
  } catch {
    return "";
  }
};

/**
 * Kabul wall time from a datetime-local input → UTC ISO string.
 * "2026-11-24T21:30" → "2026-11-24T17:00:00.000Z".
 * Returns "" for falsy/invalid input.
 */
export const kabulWallTimeToUtcIso = (wallTime) => {
  if (!wallTime || typeof wallTime !== "string") return "";
  const match = WALL_TIME_RE.exec(wallTime.trim());
  if (!match) return "";
  const [, y, mo, d, h, mi, s] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(s ?? 0);
  if (!isValidDateParts(year, month, day, hour, minute, second)) return "";
  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, second) - KABUL_OFFSET_MS;
  return new Date(utcMs).toISOString();
};

/**
 * UTC ISO string → Kabul wall time for a datetime-local input.
 * "2026-11-24T17:00:00Z" → "2026-11-24T21:30".
 * Returns "" for falsy/invalid input.
 */
export const utcIsoToKabulWallTime = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const kabul = new Date(date.getTime() + KABUL_OFFSET_MS);
  return `${kabul.getUTCFullYear()}-${pad(kabul.getUTCMonth() + 1)}-${pad(
    kabul.getUTCDate(),
  )}T${pad(kabul.getUTCHours())}:${pad(kabul.getUTCMinutes())}`;
};
