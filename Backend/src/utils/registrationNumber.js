import Counter from "../models/counter.model.js";

// Registration numbers look like SAF-000001, SAF-000002, ...
export const REGISTRATION_NUMBER_COUNTER_ID = "carRegistrationNumber";

export const formatRegistrationNumber = (seq) =>
  `SAF-${String(seq).padStart(6, "0")}`;

// Accepts "SAF-000001", "saf000001", "SAF-1" or plain "1" and returns the
// canonical "SAF-000001". Returns null for anything else.
export const normalizeRegistrationNumber = (value) => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const match = String(value)
    .trim()
    .toUpperCase()
    .match(/^(?:SAF-?)?(\d{1,9})$/);
  if (!match) return null;
  const seq = Number(match[1]);
  if (!Number.isSafeInteger(seq) || seq < 1) return null;
  return formatRegistrationNumber(seq);
};

// Atomically claim the next sequence value. findOneAndUpdate with $inc is
// a single atomic operation in MongoDB, so two admins creating listings
// at the same moment can never receive the same number. A number claimed
// by a create that later fails is simply skipped   gaps are fine,
// duplicates and reuse are not.
export const nextRegistrationNumber = async () => {
  const counter = await Counter.findOneAndUpdate(
    { _id: REGISTRATION_NUMBER_COUNTER_ID },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  ).lean();
  return formatRegistrationNumber(counter.seq);
};
