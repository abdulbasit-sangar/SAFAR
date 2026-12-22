import mongoose from "mongoose";

// In-app notifications (seller verification + listing review decisions,
// admin alerts for new submissions). One collection, recipient = Admin doc
// (superadmin or seller — sellers live in the Admin collection).
const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
    type: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    // Optional deep-link path inside the recipient's area, e.g.
    // /seller/listings or /admin/sellers.
    link: { type: String, trim: true },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

const Notification =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);

export default Notification;
