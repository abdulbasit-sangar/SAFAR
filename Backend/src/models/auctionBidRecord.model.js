import mongoose from "mongoose";
import { BID_RESULTS } from "../constants/auction.constants.js";

// Record of a bid Safar placed (manually, by an admin) at the auction for
// one approved quotation. There is NO automated bidding and NO Copart/IAAI
// API integration in this phase   an admin records the outcome after
// bidding on the provider's own site. bidCents must never exceed the
// quotation's approved max (enforced in auction.service.js).
const auctionBidRecordSchema = new mongoose.Schema(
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
    quotation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionQuotation",
      required: true,
    },
    quotationVersion: { type: Number, required: true, min: 1 },
    approvedMaxBidCents: { type: Number, required: true, min: 0 },
    bidCents: { type: Number, required: true, min: 0 },
    bidCurrency: { type: String, default: "USD", maxlength: 3 },
    bidAt: { type: Date, default: Date.now },
    operator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    result: {
      type: String,
      enum: BID_RESULTS,
      default: "pending",
    },
    evidenceRef: { type: String, trim: true, maxlength: 300 },
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
);

auctionBidRecordSchema.index({ request: 1, bidAt: -1 });
auctionBidRecordSchema.index({ vehicle: 1, bidAt: -1 });

const AuctionBidRecord = mongoose.model(
  "AuctionBidRecord",
  auctionBidRecordSchema,
);

export default AuctionBidRecord;
