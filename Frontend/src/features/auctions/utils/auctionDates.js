// USA Auction Cars   pure date helpers (no i18n import, unit-testable in
// plain Node). Auction times are stored in UTC with an IANA timezone
// string (default America/New_York); display always uses that zone via
// Intl.DateTimeFormat, never the viewer's local zone.
export const isAuctionUpcoming = (vehicle) => {
  if (!vehicle?.auctionAt) return false;
  return new Date(vehicle.auctionAt).getTime() > Date.now();
};

export const isAuctionPast = (vehicle) => {
  if (!vehicle?.auctionAt) return vehicle?.auctionStatus === "ended";
  return new Date(vehicle.auctionAt).getTime() <= Date.now();
};

// Whole time remaining until the auction, or null when there is no future
// auction date. Pure arithmetic on ms   no floats, no library.
export const timeRemaining = (auctionAt, now = Date.now()) => {
  if (!auctionAt) return null;
  const diff = new Date(auctionAt).getTime() - now;
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalSeconds = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
};

export const formatAuctionDate = (
  auctionAt,
  timeZone = "America/New_York",
  locale = "en-US",
) => {
  if (!auctionAt) return null;
  const date = new Date(auctionAt);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }
};
