import mongoose from "mongoose";
import {
  AUCTION_PROVIDERS,
  AUCTION_STATUSES,
  PUBLICATION_STATUSES,
  RUN_AND_DRIVE,
  KEYS_STATUS,
  MILEAGE_UNITS,
  MAX_AUCTION_IMAGES,
} from "../constants/auction.constants.js";
import { generateSlug } from "../utils/slugUtils.js";

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    public_id: { type: String, required: true },
  },
  { _id: false },
);

const historySchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    from: { type: mongoose.Schema.Types.Mixed },
    to: { type: mongoose.Schema.Types.Mixed },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

// USA auction vehicle   entered manually by an admin. Images are
// admin-uploaded authorized images only (never scraped). The VIN is stored
// in full but is NEVER returned by public endpoints (see the public
// projection in auction.service.js   only vinLast4 is exposed).
const auctionVehicleSchema = new mongoose.Schema(
  {
    slug: { type: String, unique: true, lowercase: true, index: true },
    make: { type: String, required: true, trim: true, maxlength: 80 },
    model: { type: String, required: true, trim: true, maxlength: 80 },
    year: {
      type: Number,
      required: true,
      min: 1990,
      max: new Date().getFullYear() + 1,
    },
    trim: { type: String, trim: true, maxlength: 80 },
    // Full VIN, admin-only. Public projection strips it (vinLast4 only).
    vin: {
      type: String,
      trim: true,
      uppercase: true,
      match: [
        /^[A-HJ-NPR-Z0-9]{5,17}$/,
        "VIN must be 5–17 characters (excluding I, O, Q)",
      ],
    },
    lotNumber: { type: String, trim: true, maxlength: 40 },
    provider: {
      type: String,
      enum: AUCTION_PROVIDERS,
      default: "copart",
    },
    // Shown publicly ONLY when an admin entered it and it is http(s).
    sourceUrl: { type: String, trim: true, maxlength: 500 },
    location: {
      city: { type: String, trim: true, maxlength: 80 },
      state: { type: String, trim: true, maxlength: 80 },
      yard: { type: String, trim: true, maxlength: 120 },
    },
    auctionAt: { type: Date },
    auctionTimezone: { type: String, trim: true, default: "America/New_York" },
    auctionStatus: {
      type: String,
      enum: AUCTION_STATUSES,
      default: "unknown",
    },
    // Integer minor units (cents) + currency   never floats.
    currentBidCents: { type: Number, min: 0, default: null },
    currentBidCurrency: { type: String, default: "USD", maxlength: 3 },
    reserveCents: { type: Number, min: 0, default: null },
    reserveCurrency: { type: String, default: "USD", maxlength: 3 },
    mileage: { type: Number, min: 0, default: null },
    mileageUnit: { type: String, enum: MILEAGE_UNITS, default: "miles" },
    odometerStatus: { type: String, trim: true, maxlength: 80 },
    engine: { type: String, trim: true, maxlength: 120 },
    transmission: { type: String, trim: true, maxlength: 80 },
    fuel: { type: String, trim: true, maxlength: 80 },
    drivetrain: { type: String, trim: true, maxlength: 80 },
    bodyStyle: { type: String, trim: true, maxlength: 80 },
    exteriorColor: { type: String, trim: true, maxlength: 80 },
    titleType: { type: String, trim: true, maxlength: 80 },
    primaryDamage: { type: String, trim: true, maxlength: 120 },
    secondaryDamage: { type: String, trim: true, maxlength: 120 },
    runAndDrive: { type: String, enum: RUN_AND_DRIVE, default: "unknown" },
    keys: { type: String, enum: KEYS_STATUS, default: "unknown" },
    description: { type: String, trim: true, maxlength: 4000 },
    conditionNotes: { type: String, trim: true, maxlength: 4000 },
    images: {
      type: [imageSchema],
      validate: {
        validator: (arr) => arr.length <= MAX_AUCTION_IMAGES,
        message: `An auction vehicle can have a maximum of ${MAX_AUCTION_IMAGES} images`,
      },
      default: [],
    },
    publicationStatus: {
      type: String,
      enum: PUBLICATION_STATUSES,
      default: "draft",
    },
    // Latest quotation for this vehicle (if any). Public detail shows an
    // estimate ONLY from a sent/approved quotation   never invented lines.
    currentQuotationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuctionQuotation",
      default: null,
    },
    // Admin-only notes. Never included in the public projection.
    adminNotes: { type: String, trim: true, maxlength: 4000 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
    },
    lastVerifiedAt: { type: Date, default: null },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true },
);

auctionVehicleSchema.index({
  publicationStatus: 1,
  auctionStatus: 1,
  auctionAt: 1,
});
auctionVehicleSchema.index(
  { provider: 1, lotNumber: 1 },
  { unique: true, sparse: true },
);
auctionVehicleSchema.index({ make: 1, model: 1, year: 1 });
auctionVehicleSchema.index({ publicationStatus: 1, "location.state": 1 });
auctionVehicleSchema.index({ createdBy: 1, createdAt: -1 });
auctionVehicleSchema.index({ "images.public_id": 1 });

auctionVehicleSchema.pre("save", function (next) {
  if (!this.isModified("make") && !this.isModified("model") && this.slug)
    return next();
  const base = generateSlug(`${this.make} ${this.model} ${this.year}`);
  const suffix = this._id.toString().slice(-6);
  this.slug = `${base}-${suffix}`;
  next();
});

const AuctionVehicle = mongoose.model("AuctionVehicle", auctionVehicleSchema);

export default AuctionVehicle;
