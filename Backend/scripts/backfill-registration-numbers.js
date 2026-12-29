// One-time backfill: give every existing listing that has no
// registrationNumber one, oldest first (createdAt, then _id), continuing
// from the atomic counter so numbers never collide with ones already
// issued to new listings. Safe to re-run: listings that already have a
// number are never touched, and the counter only moves forward.
//
// Usage (from Backend/, with MONGODB_URI in .env):
//   node scripts/backfill-registration-numbers.js           (dry run)
//   node scripts/backfill-registration-numbers.js --apply   (write)
import "dotenv/config";
import mongoose from "mongoose";
import Car from "../src/models/car.model.js";
import Counter from "../src/models/counter.model.js";
import {
  REGISTRATION_NUMBER_COUNTER_ID,
  formatRegistrationNumber,
} from "../src/utils/registrationNumber.js";

const apply = process.argv.includes("--apply");

const main = async () => {
  if (!process.env.MONGODB_URI)
    throw new Error("MONGODB_URI is not configured.");
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    await Car.createIndexes();
    const missing = await Car.find({
      $or: [
        { registrationNumber: { $exists: false } },
        { registrationNumber: null },
        { registrationNumber: "" },
      ],
    })
      .select("_id title createdAt")
      .sort({ createdAt: 1, _id: 1 })
      .lean();

    // Never start below the highest number already issued, even if the
    // counter document was lost   scan existing numbers once.
    const existing = await Car.find({ registrationNumber: /^SAF-\d+$/ })
      .select("registrationNumber")
      .lean();
    const maxExisting = existing.reduce((max, car) => {
      const seq = Number(car.registrationNumber.slice(4));
      return Number.isSafeInteger(seq) ? Math.max(max, seq) : max;
    }, 0);
    const counter = await Counter.findById(
      REGISTRATION_NUMBER_COUNTER_ID,
    ).lean();
    let seq = Math.max(counter?.seq ?? 0, maxExisting);

    console.log(
      `${missing.length} listing(s) without a registration number; ` +
        `next number would be ${formatRegistrationNumber(seq + 1)}.`,
    );
    if (!apply) {
      console.log("Dry run only   re-run with --apply to write.");
      return;
    }

    for (const car of missing) {
      seq += 1;
      const registrationNumber = formatRegistrationNumber(seq);
      // Guarded update: only fills a still-empty field, so a concurrent
      // create/backfill can never overwrite an issued number.
      const result = await Car.updateOne(
        {
          _id: car._id,
          $or: [
            { registrationNumber: { $exists: false } },
            { registrationNumber: null },
            { registrationNumber: "" },
          ],
        },
        { $set: { registrationNumber } },
      );
      if (result.modifiedCount) {
        console.log(`${car._id} (${car.title}) -> ${registrationNumber}`);
      }
    }

    // Leave the counter at the highest issued value so the next created
    // listing continues the sequence.
    await Counter.findOneAndUpdate(
      { _id: REGISTRATION_NUMBER_COUNTER_ID },
      { $max: { seq } },
      { upsert: true },
    );
    console.log(`Done. Counter is now at ${seq}.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
