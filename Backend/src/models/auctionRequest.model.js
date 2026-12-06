import mongoose from "mongoose";
import { REQUEST_STATUSES, CONTACT_METHODS } from "../constants/auction.constants.js";

const historySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    at: { type: Date, default: Date.now },
    note: { type: String, maxlength: 1000 },
  },
  { _id: false },
);

const internalNoteSchema = new mongoose.Schema(
  {
    note: { type: String, required: true, maxlength: 2000 },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

// Guest bid/estimate request for one auction vehicle. Guests need NO
// account (no customer accounts exist). The requester is identified by
// name + phone; the same phone + vehicle within 24h is a duplicate.
const auctionRequestSchema = new mongoose.Schema(
  {
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionVehicle",
      required: true,
    },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    contactMethod: {
      type: String,
      enum: CONTACT_METHODS,
      default: "phone",
    },
    // Integer minor units (cents). Optional: the customer states the most
    // they are willing to bid / their total budget.
    maxBidCents: { type: Number, min: 0, default: null },
    budgetCents: { type: Number, min: 0, default: null },
    message: { type: String, trim: true, maxlength: 2000 },
    acknowledgements: {
      // All three must be true: the customer confirms they understand
      // prices are estimates, that submitting is NOT a bid, and that
      // Safar may contact them about this request.
      estimateUnderstood: { type: Boolean, required: true },
      noBidOnSubmit: { type: Boolean, required: true },
      contactConsent: { type: Boolean, required: true },
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: "submitted",
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    // Admin-only. Never returned to guests (guests never fetch requests).
    internalNotes: { type: [internalNoteSchema], default: [] },
    history: { type: [historySchema], default: [] },
    // Idempotency: a client-supplied Idempotency-Key, or the hash of the
    // request body when no key is supplied. Replays return the existing
    // request instead of creating a duplicate.
    idempotencyKey: { type: String, trim: true },
    requestHash: { type: String, trim: true },
  },
  { timestamps: true },
);

auctionRequestSchema.index({ vehicle: 1, createdAt: -1 });
auctionRequestSchema.index({ status: 1, createdAt: -1 });
auctionRequestSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
auctionRequestSchema.index({ phone: 1, vehicle: 1, createdAt: -1 });
auctionRequestSchema.index({ assignedTo: 1, createdAt: -1 });

const AuctionRequest = mongoose.model("AuctionRequest", auctionRequestSchema);

export default AuctionRequest;
