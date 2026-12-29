import mongoose from "mongoose";
import {
  QUOTATION_STATUSES,
  QUOTATION_LINE_CATEGORIES,
} from "../constants/auction.constants.js";

const lineSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: QUOTATION_LINE_CATEGORIES,
      required: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    // Integer minor units (cents), never floats.
    amountCents: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD", maxlength: 3 },
    // Optional FX detail   null unless the admin supplies rate + source +
    // timestamp. Quotation currency is USD only in this phase.
    fxRate: { type: Number, default: null },
    fxSource: { type: String, trim: true, maxlength: 120, default: null },
    fxAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false },
);

// Written quotation for one request. Versions are per-request, starting at
// 1 and incrementing on every revision. totalCents is ALWAYS computed
// server-side from the lines. An approved quotation is the ONLY basis for
// recording a bid, and only up to its approved max.
const auctionQuotationSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionRequest",
      required: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionVehicle",
      required: true,
    },
    version: { type: Number, required: true, min: 1 },
    lines: {
      type: [lineSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: "A quotation needs at least one line",
      },
    },
    totalCents: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD", maxlength: 3 },
    maxBidCents: { type: Number, required: true, min: 0 },
    maxBidCurrency: { type: String, default: "USD", maxlength: 3 },
    status: {
      type: String,
      enum: QUOTATION_STATUSES,
      default: "draft",
    },
    validUntil: { type: Date, default: null },
    termsVersion: { type: String, trim: true, maxlength: 60, default: null },
    // Denormalised copy of the configured SAFAR fee at quotation time, for
    // audit. The fee line itself (category "safar_service_fee") must equal
    // the configured fee   enforced in auction.service.js.
    safarFeeCents: { type: Number, min: 0, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    sentAt: { type: Date, default: null },
    decision: {
      decision: { type: String, enum: ["approved", "rejected"], default: null },
      at: { type: Date, default: null },
      byCustomerName: {
        type: String,
        trim: true,
        maxlength: 120,
        default: null,
      },
    },
    supersedes: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionQuotation",
      default: null,
    },
  },
  { timestamps: true },
);

auctionQuotationSchema.index({ request: 1, version: 1 }, { unique: true });
auctionQuotationSchema.index({ vehicle: 1, createdAt: -1 });
auctionQuotationSchema.index({ status: 1, validUntil: 1 });

const AuctionQuotation = mongoose.model(
  "AuctionQuotation",
  auctionQuotationSchema,
);

export default AuctionQuotation;
