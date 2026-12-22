import mongoose from "mongoose";

// Administrative activity log. Records verification and listing-review
// decisions (who did what to which seller/listing, with the reason).
// Append-only: nothing in the app updates or deletes these documents.
const activityLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
    actorRole: { type: String, trim: true },
    action: { type: String, required: true, trim: true, index: true },
    targetType: { type: String, trim: true }, // "seller" | "listing"
    targetId: { type: mongoose.Schema.Types.ObjectId, index: true },
    details: { type: String, trim: true },
  },
  { timestamps: true },
);

activityLogSchema.index({ createdAt: -1 });

const ActivityLog =
  mongoose.models.ActivityLog ||
  mongoose.model("ActivityLog", activityLogSchema);

export default ActivityLog;
