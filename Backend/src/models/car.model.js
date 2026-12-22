import mongoose from "mongoose";
import {
  FUEL_TYPE,
  BODY_TYPE,
  TRANSMISSION,
  CONDITION,
  CAR_BRANDS,
  LOCATIONS,
  MIN_CAR_YEAR,
  VEHICLE_FEATURES,
  CURRENCY_CODES,
  DEFAULT_CURRENCY,
  MILEAGE_UNITS,
  DEFAULT_MILEAGE_UNIT,
  MAX_CAR_IMAGES,
} from "../constants/car.constants.js";
import { generateSlug } from "../utils/slugUtils.js";

// ─── Image sub-schema ─────────────────────────────────────────────────────────
const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
    },
    public_id: {
      type: String,
      required: true, // needed to delete from ImageKit
    },
  },
  { _id: false }, // no separate _id for each image object
);

// ─── Car schema ───────────────────────────────────────────────────────────────
const carSchema = new mongoose.Schema(
  {
    // ── Core identity ──────────────────────────────────────────────────────────
    title: {
      type: String,
      required: [true, "Car title is required"],
      trim: true,
      maxlength: [150, "Title must not exceed 150 characters"],
    },

    slug: {
      type: String,
      unique: true,
      lowercase: true,
      index: true,
    },

    // Automatic Registration Number (SAF-000001, SAF-000002, ...).
    // Generated server-side at creation from an atomic counter (see
    // utils/registrationNumber.js) — never accepted from client input,
    // never editable afterwards (immutable), and unique across every
    // listing ever created, including deleted ones (the counter only
    // moves forward). Sparse so listings created before this feature
    // (until the backfill script runs) don't collide on a missing value.
    registrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      immutable: true,
      unique: true,
      sparse: true,
      index: true,
      match: [
        /^SAF-\d{6,}$/,
        "Registration number must look like SAF-000001",
      ],
    },

    creationOperationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ListingCreation",
      unique: true,
      sparse: true,
      index: true,
      select: false,
    },

    // ── Make & model ───────────────────────────────────────────────────────────
    // Validated against the centralized CAR_BRANDS list so a client can't
    // bypass the frontend dropdown and write an arbitrary brand directly
    // through the API (see car.constants.js — single source of truth,
    // also served via GET /api/cars/options).
    brand: {
      type: String,
      required: [true, "Brand is required"],
      trim: true,
      enum: {
        values: CAR_BRANDS,
        message: `Brand must be one of: ${CAR_BRANDS.join(", ")}`,
      },
      // No single-field index: { brand: 1, price: 1 } below serves brand
      // queries via its prefix (only regex filters exist; no btree use).
    },

    model: {
      type: String,
      required: [true, "Model is required"],
      trim: true,
      index: true, // frequently filtered
    },

    year: {
      type: Number,
      required: [true, "Year is required"],
      min: [MIN_CAR_YEAR, `Year must be ${MIN_CAR_YEAR} or later`],
      max: [new Date().getFullYear() + 1, "Year cannot be in the future"],
      index: true,
    },

    // ── Pricing ────────────────────────────────────────────────────────────────
    price: {
      type: Number,
      required: [true, "Price is required"],
      min: [0, "Price cannot be negative"],
      // No single-field index: every price query also filters isHidden,
      // so { isHidden: 1, price: 1 } below dominates this one.
    },

    // Currency Selection: stored separately from the numeric price — never
    // as part of a formatted string ("$12,000") — so price math (search
    // range filters, sorting) stays on a clean Number. Defaults to USD so
    // every pre-existing listing (created before this field existed) reads
    // correctly with no migration needed.
    currency: {
      type: String,
      enum: {
        values: CURRENCY_CODES,
        message: `Currency must be one of: ${CURRENCY_CODES.join(", ")}`,
      },
      default: DEFAULT_CURRENCY,
    },

    // ── Specs ──────────────────────────────────────────────────────────────────
    mileage: {
      type: Number,
      min: [0, "Mileage cannot be negative"],
      default: 0,
    },

    // Mileage Unit: stored separately from the numeric mileage — same
    // rationale as `currency` above. Defaults to "km" (the unit every
    // pre-existing listing was implicitly created in).
    mileageUnit: {
      type: String,
      enum: {
        values: MILEAGE_UNITS,
        message: `Mileage unit must be one of: ${MILEAGE_UNITS.join(", ")}`,
      },
      default: DEFAULT_MILEAGE_UNIT,
    },

    fuelType: {
      type: String,
      enum: {
        values: Object.values(FUEL_TYPE),
        message: `Fuel type must be one of: ${Object.values(FUEL_TYPE).join(", ")}`,
      },
      index: true,
    },

    bodyType: {
      type: String,
      enum: {
        values: Object.values(BODY_TYPE),
        message: `Body type must be one of: ${Object.values(BODY_TYPE).join(", ")}`,
      },
      index: true,
    },

    transmission: {
      type: String,
      enum: {
        values: Object.values(TRANSMISSION),
        message: `Transmission must be one of: ${Object.values(TRANSMISSION).join(", ")}`,
      },
    },

    condition: {
      type: String,
      enum: {
        values: Object.values(CONDITION),
        message: `Condition must be one of: ${Object.values(CONDITION).join(", ")}`,
      },
      default: CONDITION.USED,
    },

    engineCC: {
      type: Number,
      min: [0, "Engine CC cannot be negative"],
    },

    // Engine cylinder count (e.g. 4, 6, 8) — chosen from a dropdown in the
    // admin listing form; optional, older listings simply have none.
    cylinders: {
      type: Number,
      min: 1,
      max: 16,
    },

    color: {
      type: String,
      trim: true,
    },

    // VIN / Vehicle Identification Number — optional (older/local listings
    // may not have one), but validated when present: real VINs are 17
    // alphanumeric characters excluding I/O/Q (easily confused with 1/0),
    // though some markets/older vehicles use shorter codes, so this accepts
    // 5–17 characters of that alphabet rather than hard-requiring exactly
    // 17. Stored uppercase for consistent search/display. `sparse: true` so
    // the unique-ish nature of a VIN doesn't collide with the many existing
    // listings that have none.
    vin: {
      type: String,
      trim: true,
      uppercase: true,
      match: [
        /^[A-HJ-NPR-Z0-9]{5,17}$/,
        "VIN must be 5–17 characters (letters and numbers, excluding I, O, and Q)",
      ],
      index: true,
      sparse: true,
    },

    // ── Seller Information (moved from the Admin profile to the listing
    // itself — see PATCH history: previously Car.createdBy -> Admin.phone/
    // location; now each listing carries its own seller contact so a
    // single admin/manager can list vehicles for different sellers) ───────────
    sellerPhone: {
      type: String,
      trim: true,
      maxlength: [20, "Phone number must not exceed 20 characters"],
    },

    sellerWhatsapp: {
      type: String,
      trim: true,
      maxlength: [20, "WhatsApp number must not exceed 20 characters"],
    },

    sellerLocation: {
      type: String,
      trim: true,
      maxlength: [100, "Location must not exceed 100 characters"],
    },

    // ── Location ───────────────────────────────────────────────────────────────
    // Validated against the centralized LOCATIONS list — Afghan
    // provinces/cities (PROVINCES) plus the special "Dubai Cars" / "On The
    // Way" category values (SPECIAL_LOCATIONS). Same rationale as `brand`
    // above; see car.constants.js for how these special values drive
    // catalog categorization.
    province: {
      type: String,
      required: [true, "Province is required"],
      trim: true,
      enum: {
        values: LOCATIONS,
        message: `Location must be one of: ${LOCATIONS.join(", ")}`,
      },
      index: true,
    },

    city: {
      type: String,
      trim: true,
    },

    // ── Import info ────────────────────────────────────────────────────────────
    importedDate: {
      type: Date,
    },

    // ── USA Auction Cars (province === LOCATION_USA_AUCTION) ─────────────────
    // A location type inside this same listing model — NOT a separate
    // service/model. Only listings whose province is "USA Auction Cars"
    // carry these fields; every other listing leaves them empty and is
    // completely unaffected. Sale time is stored as a UTC Date (the
    // frontend converts Kabul wall time ↔ UTC explicitly — see
    // Frontend/src/shared/utils/saleTime.js); display always formats it
    // in Asia/Kabul.
    saleTime: {
      type: Date,
    },

    // Copart lot number, shown on the card and the details page.
    lotNumber: {
      type: String,
      trim: true,
      maxlength: [40, "Lot number must not exceed 40 characters"],
    },

    // Original Copart auction URL. Shown only as a "View Original Auction"
    // link — the long URL itself is never displayed or reproduced.
    directLink: {
      type: String,
      trim: true,
      maxlength: [500, "Direct link must not exceed 500 characters"],
      match: [
        /^https?:\/\/\S+$/i,
        "Direct link must be a valid http(s) URL",
      ],
    },

    // Copart title type for the listing.
    titleType: {
      type: String,
      trim: true,
      enum: {
        values: ["clean", "salvage", "rebuilt", "junk", "parts_only"],
        message:
          "Title type must be one of: clean, salvage, rebuilt, junk, parts_only",
      },
    },

    // Engine description as shown on Copart, e.g. "2.5L 4".
    engineType: {
      type: String,
      trim: true,
      maxlength: [120, "Engine type must not exceed 120 characters"],
    },

    // Interior colour as shown on Copart. The existing Color field is the
    // exterior colour — there is no separate exterior field.
    interiorColor: {
      type: String,
      trim: true,
      maxlength: [120, "Interior color must not exceed 120 characters"],
    },

    // Exact Copart yard address for the listing.
    address: {
      type: String,
      trim: true,
      maxlength: [200, "Address must not exceed 200 characters"],
    },

    // Auction house running the sale (Copart, IAAI or another house).
    auctionProvider: {
      type: String,
      trim: true,
      enum: {
        values: ["copart", "iaai", "other"],
        message: "Auction provider must be one of: copart, iaai, other",
      },
    },

    // Estimated expenses, all in USD. Grouped so the form and the details
    // page can render per-group subtotals. Every amount is editable per
    // listing; the global starting-point defaults live separately in the
    // ExpenseConfig document (see models/expenseConfig.model.js), never here.
    expenses: {
      type: new mongoose.Schema(
        {
          copart: {
            winningBidPrice: { type: Number, min: 0, default: 0 },
            buyerFee: { type: Number, min: 0, default: 0 },
            virtualBidFee: { type: Number, min: 0, default: 0 },
            gateFee: { type: Number, min: 0, default: 0 },
            environmentalFee: { type: Number, min: 0, default: 0 },
            titleMailingFee: { type: Number, min: 0, default: 0 },
          },
          usaTransport: {
            inlandTransportation: { type: Number, min: 0, default: 0 },
            loadingFee: { type: Number, min: 0, default: 0 },
            exportDocumentationFee: { type: Number, min: 0, default: 0 },
            portHandlingFee: { type: Number, min: 0, default: 0 },
            oceanShippingFee: { type: Number, min: 0, default: 0 },
            marineInsurance: { type: Number, min: 0, default: 0 },
          },
          afghanistan: {
            destinationPortCharges: { type: Number, min: 0, default: 0 },
            transitTransportation: { type: Number, min: 0, default: 0 },
            customsDuty: { type: Number, min: 0, default: 0 },
            customsClearanceFee: { type: Number, min: 0, default: 0 },
            transportationWithinAfghanistan: {
              type: Number,
              min: 0,
              default: 0,
            },
          },
          other: {
            otherExpenses: { type: Number, min: 0, default: 0 },
          },
          expenseNotes: {
            type: String,
            trim: true,
            maxlength: [500, "Expense notes must not exceed 500 characters"],
          },
        },
        { _id: false },
      ),
      default: () => ({}),
    },

    // Stored totals, ALWAYS recomputed server-side on create/update (see
    // utils/expenseTotals.js) — client-sent totals are ignored. Rule:
    // totalCopart sums ALL copart fields INCLUDING winningBidPrice;
    // totalEstimatedCost = totalCopart + totalUsaTransport +
    // totalAfghanistan + totalOther, so the winning bid is counted
    // exactly once.
    expenseTotals: {
      type: new mongoose.Schema(
        {
          totalCopart: { type: Number, min: 0, default: 0 },
          totalUsaTransport: { type: Number, min: 0, default: 0 },
          totalAfghanistan: { type: Number, min: 0, default: 0 },
          totalOther: { type: Number, min: 0, default: 0 },
          totalEstimatedCost: { type: Number, min: 0, default: 0 },
        },
        { _id: false },
      ),
      default: () => ({}),
    },

    // ── Description ────────────────────────────────────────────────────────────
    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description must not exceed 2000 characters"],
    },

    // ── Images ─────────────────────────────────────────────────────────────────
    images: {
      type: [imageSchema],
      validate: {
        validator: (arr) => arr.length <= MAX_CAR_IMAGES,
        message: `A car can have a maximum of ${MAX_CAR_IMAGES} images`,
      },
      default: [],
    },

    // ── Admin content management flags ────────────────────────────────────────
    featured: {
      type: Boolean,
      default: false,
      index: true, // homepage query filters by this
    },

    isHidden: {
      type: Boolean,
      default: false,
      // No single-field index: five compound indexes below share the
      // { isHidden: 1 } prefix, which serves every isHidden equality query.
    },

    // Sold Vehicle Indicator: set only via PATCH /api/cars/sold/:id
    // (Admin/Manager only — see toggleSoldCarService). Not marked `required`
    // so existing listings created before this feature default to `false`
    // without any manual migration.
    isSold: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Vehicle Features System: a structured array of feature identifiers,
    // validated against the centralized VEHICLE_FEATURES list (see
    // car.constants.js — same rationale as `brand`/`province` above). A
    // plain string array was chosen over dozens of boolean fields per the
    // spec — easy to extend by editing FEATURE_GROUPS in one place, and old
    // listings without this field simply default to an empty array.
    features: {
      type: [String],
      enum: {
        values: VEHICLE_FEATURES,
        message: `Feature must be one of the supported vehicle features`,
      },
      default: [],
      validate: {
        validator: (arr) => arr.length <= 60,
        message: "Too many features selected",
      },
    },

    // Manager/Sub-Admin RBAC: tracks which admin/manager created this
    // listing. Always set by the backend from the authenticated JWT user
    // (req.admin._id) — never trusted from client input (see
    // car.controller.js / createCarService). NOT marked `required` at the
    // schema level so listings created before this feature was added
    // continue to load and save without any manual migration.
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      index: true,
    },

    // Seller listing review: seller-created listings start "pending"
    // and only become public after admin approval. Admin-created and
    // pre-existing listings are "approved" (default + $nin public
    // filter also treats a missing field as approved for legacy docs).
    reviewStatus: {
      type: String,
      enum: ["approved", "pending", "rejected"],
      default: "approved",
      index: true,
    },
    reviewReason: { type: String, trim: true, maxlength: 1000 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    reviewedAt: { type: Date },
  },
  {
    timestamps: true, // createdAt, updatedAt
  },
);

// ─── Compound indexes for common query combinations ───────────────────────────
carSchema.index({ brand: 1, price: 1 });
carSchema.index({ isHidden: 1, featured: 1 });
carSchema.index({ isHidden: 1, createdAt: -1 });
// NOTE: { isHidden: 1, isSold: 1 } was removed (2026-11-04 audit): no query
// filters isHidden+isSold with equality on both — admin status filters use
// isSold alone (served by the single-field index) and public queries never
// filter isSold. The old index lingers in existing databases until dropped
// manually; see the index audit report for the drop commands.
carSchema.index({ isHidden: 1, price: 1 });
carSchema.index({ isHidden: 1, mileage: 1 });
// Multikey index for the pre-deletion reference checks
// (imageCleanup.service.js + upload.middleware.js): without it, every image
// delete scans the whole collection for {"images.public_id": {$in: [...]}}.
carSchema.index({ "images.public_id": 1 });
// USA Auction Cars page sorts by sale time within the one province value.
carSchema.index({ province: 1, saleTime: 1 });
// ─── Pre-save hook: auto-generate slug from title + partial _id ───────────────
carSchema.pre("save", async function (next) {
  if (!this.isModified("title") && this.slug) return next();

  const base = generateSlug(this.title);
  const suffix = this._id.toString().slice(-6); // last 6 chars of ObjectId for uniqueness
  this.slug = `${base}-${suffix}`;
  next();
});

const Car = mongoose.model("Car", carSchema);

export default Car;
