import { useEffect, useState } from "react";
import { timeRemaining } from "../utils/auctionDates.js";

// Live countdown to the auction. Renders nothing once the auction time
// has passed or when no auction date is set   never a negative timer.
export const AuctionCountdown = ({ auctionAt }) => {
  const [remaining, setRemaining] = useState(() => timeRemaining(auctionAt));

  useEffect(() => {
    setRemaining(timeRemaining(auctionAt));
    const timer = setInterval(
      () => setRemaining(timeRemaining(auctionAt)),
      1000,
    );
    return () => clearInterval(timer);
  }, [auctionAt]);

  if (!remaining) return null;
  const pad = (n) => String(n).padStart(2, "0");
  const parts = [
    { value: remaining.days, unit: "d" },
    { value: pad(remaining.hours), unit: "h" },
    { value: pad(remaining.minutes), unit: "m" },
    { value: pad(remaining.seconds), unit: "s" },
  ];
  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-bone"
      dir="ltr"
    >
      {parts.map((part, i) => (
        <span key={part.unit}>
          {part.value}
          {part.unit}
          {i < parts.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
};
