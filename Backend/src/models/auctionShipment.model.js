import mongoose from "mongoose";
import { SHIPMENT_MILESTONE_STATUSES } from "../constants/auction.constants.js";

const confirmedLineSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true, maxlength: 300 },
    // Integer minor units (cents). These are CONFIRMED charges, kept
    // separate from quotation estimates   never mixed into a quotation.
    amountCents: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD", maxlength: 3 },
  },
  { _id: false },
);

const customerUpdateSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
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

// Shipment / delivery tracking for a won auction vehicle. One shipment per
// request (created after a bid is won). Milestones are simple string enums
// per field; there is no payment processing and no notification service in
// this phase   customerUpdates are the written record of what was told to
// the customer, entered manually by an admin.
const auctionShipmentSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionRequest",
      required: true,
      unique: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionVehicle",
      required: true,
    },
    bidRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionBidRecord",
      default: null,
    },
    purchaseStatus: {
      type: String,
      enum: SHIPMENT_MILESTONE_STATUSES,
      default: "pending",
    },
    pickupStatus: {
      type: String,
      enum: SHIPMENT_MILESTONE_STATUSES,
      default: "pending",
    },
    exportStatus: {
      type: String,
      enum: SHIPMENT_MILESTONE_STATUSES,
      default: "pending",
    },
    shippingMethod: { type: String, trim: true, maxlength: 120 },
    shipmentRef: { type: String, trim: true, maxlength: 120 },
    vessel: { type: String, trim: true, maxlength: 120 },
    container: { type: String, trim: true, maxlength: 120 },
    tracking: { type: String, trim: true, maxlength: 200 },
    estimatedDeparture: { type: Date, default: null },
    actualDeparture: { type: Date, default: null },
    estimatedArrival: { type: Date, default: null },
    actualArrival: { type: Date, default: null },
    customsStatus: {
      type: String,
      enum: SHIPMENT_MILESTONE_STATUSES,
      default: "pending",
    },
    deliveryStatus: {
      type: String,
      enum: SHIPMENT_MILESTONE_STATUSES,
      default: "pending",
    },
    confirmedLines: { type: [confirmedLineSchema], default: [] },
    customerUpdates: { type: [customerUpdateSchema], default: [] },
    internalNotes: { type: [internalNoteSchema], default: [] },
  },
  { timestamps: true },
);

auctionShipmentSchema.index({ vehicle: 1 });
auctionShipmentSchema.index({ deliveryStatus: 1, createdAt: -1 });

const AuctionShipment = mongoose.model(
  "AuctionShipment",
  auctionShipmentSchema,
);

export default AuctionShipment;
