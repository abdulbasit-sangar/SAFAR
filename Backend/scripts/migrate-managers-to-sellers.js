// One-time migration: legacy "manager" accounts become verified
// "seller" accounts (they were already superadmin-activated under the
// old flow, so verification is grandfathered). Existing listings keep
// their createdBy owner and stay public (reviewStatus defaults to
// "approved"; missing field is also treated as approved publicly).
// Safe to re-run: only role:"manager" documents are touched. The app
// also normalizes/migrates on seller login, so this script is the
// clean-up, not a hard prerequisite.
//
// Usage (from Backend/, with MONGODB_URI in .env):
//   node scripts/migrate-managers-to-sellers.js           (dry run)
//   node scripts/migrate-managers-to-sellers.js --apply   (write)
import "dotenv/config";
import mongoose from "mongoose";
import Admin from "../src/models/admin.model.js";

const apply = process.argv.includes("--apply");

const main = async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured.");
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const managers = await Admin.find({ role: "manager" })
      .select("_id username email isActive verificationStatus")
      .lean();
    console.log(`Legacy manager accounts found: ${managers.length}`);
    for (const m of managers) {
      console.log(` - ${m.email} (active: ${m.isActive})`);
    }
    if (!apply) {
      console.log("Dry run only. Re-run with --apply to migrate them to verified sellers.");
      return;
    }
    const result = await Admin.updateMany(
      { role: "manager" },
      {
        $set: {
          role: "seller",
          verificationStatus: "verified",
          verificationReviewedAt: new Date(),
        },
      },
    );
    console.log(`Migrated ${result.modifiedCount} manager(s) to verified sellers.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
