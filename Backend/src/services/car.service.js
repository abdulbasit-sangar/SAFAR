import mongoose from "mongoose";
import Car from "../models/car.model.js";
import {
  uploadManyToImageKit,
  deleteManyFromImageKit,
} from "../middlewares/upload.middleware.js";
import { ApiError } from "../utils/apiHelpers.js";
import {
  FUEL_TYPE,
  BODY_TYPE,
  TRANSMISSION,
  CONDITION,
  CAR_BRANDS,
  CAR_MODELS_BY_BRAND,
  PROVINCES,
  LOCATIONS,
  SPECIAL_LOCATIONS,
  LOCATION_DUBAI,
  LOCATION_AFGHANISTAN,
  LOCATION_USA_AUCTION,
  LOCATION_ON_THE_WAY,
  ENGINE_CC_OPTIONS,
  getCarYears,
  FEATURE_GROUPS,
  VEHICLE_FEATURES,
  CURRENCIES,
  MILEAGE_UNITS,
  MAX_CAR_IMAGES,
  MIN_IMAGES_TO_PUBLISH,
  countValidImages,
} from "../constants/car.constants.js";
import { deleteFromImageKit } from "../middlewares/upload.middleware.js";
import {
  nextRegistrationNumber,
  normalizeRegistrationNumber,
} from "../utils/registrationNumber.js";
import { createImageCleanupTask } from "./imageCleanup.service.js";
import Admin from "../models/admin.model.js";
import {
  notifyUser,
  notifySuperadmins,
  logActivity,
} from "./notification.service.js";
import { minImagesError, maxImagesError } from "../utils/imageRules.js";
import {
  computeExpenseTotals,
  normalizeExpenses,
} from "../utils/expenseTotals.js";

// ─────────────────────────────────────────────────────────────────────────────
// SHARED HELPERS
// ─────────────────────────────────────────────────────────────────────────────

export const validateObjectId = (id, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}: ${id}`);
  }
};

// ─── Manager ownership ──────────────────────────────────────────────────────
// Managers may only see and touch their OWN listings. Superadmins may act on
// any listing. Listings created before `createdBy` existed (or without one)
// are superadmin-only, so a brand-new manager account starts with an empty
// list until the manager creates their first listing.
//
// This replaces the old opt-in `requireCarAccess` helper: ownership is now
// always enforced, not behind a CAR_MANAGER_OWNERSHIP flag.
export const isSellerRole = (role) => role === "seller" || role === "manager";

export const assertSellerOwnsCar = async (admin, id) => {
  if (!admin || !isSellerRole(admin.role)) return; // superadmin: no restriction
  validateObjectId(id, "car ID");
  const car = await Car.findById(id).select("createdBy").lean();
  if (!car) throw new ApiError(404, "Car not found");
  if (!car.createdBy || String(car.createdBy) !== String(admin._id)) {
    throw new ApiError(403, "You can only manage your own listings");
  }
};

// The `province` filter only ever receives values from the controlled
// location dropdowns (never free text   free-text search goes through the
// keyword field), so every value is matched exactly and case-insensitively.
// Exact matching prevents "Herat" from also returning "From America to
// Herat" and "From Dubai to Herat".
const buildProvinceFilter = (province) => {
  const escaped = province.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}$`, "i");
};

// USA Auction Cars listings (province === "USA Auction Cars") are a
// location type inside this same model, but they must NOT appear in the
// ordinary public surfaces (All Cars, search, featured, similar)   they
// live only on the dedicated /usa-auction-cars page, reached through
// filterCarsService with province=USA Auction Cars. The admin path
// (includeHidden=true) intentionally does NOT apply this exclusion
// admins/managers must see and manage every listing.
const NOT_USA_AUCTION = { province: { $ne: LOCATION_USA_AUCTION } };

// Only admin-approved listings are public. $nin also matches legacy
// documents without the field (pre-review listings stay public).
export const PUBLIC_REVIEW_FILTER = {
  reviewStatus: { $nin: ["pending", "rejected"] },
};

// Public card projections   the USA auction fields are included so the
// USA page cards can show sale time / lot number / link without a second
// fetch. The public detail endpoint (getCarByIdService) returns the full
// document, so it needs no change.
const PUBLIC_AUCTION_FIELDS =
  "saleTime lotNumber directLink titleType auctionProvider engineType interiorColor address expenses expenseTotals";

// Every sort ends with a unique `_id` tie-breaker so cars with equal values
// keep a deterministic order. Without it MongoDB may order ties differently
// per query, so skip/limit batches could repeat or skip cars while scrolling.
const SORT_MAP = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: -1 },
  mileage_low: { mileage: 1, _id: 1 },
  // Earliest sale first. Plain find() sorts put null/missing saleTime
  // FIRST in ascending order, so filterCarsService handles this sort with
  // an aggregation ($ifNull → far-future date) to keep dateless listings
  // last; this entry is the fallback for the other list endpoints.
  sale_time: { saleTime: 1, _id: 1 },
};

// Combined sort support: the Filter & Sort drawer can pick a price sort
// AND the mileage sort together, sent as one comma-separated value
// (e.g. "price_asc,mileage_low" = price first, then mileage). Single
// values behave exactly as before; unknown parts are ignored and an
// empty/invalid value falls back to newest, so old links keep working.
const resolveSortOption = (sortParam) => {
  const parts = String(sortParam || "")
    .split(",")
    .map((part) => part.trim())
    .filter((part, index, all) => SORT_MAP[part] && all.indexOf(part) === index)
    .slice(0, 3);

  if (parts.length === 0) return SORT_MAP.newest;
  if (parts.length === 1) return SORT_MAP[parts[0]];

  const combined = {};
  for (const part of parts) {
    for (const [field, direction] of Object.entries(SORT_MAP[part])) {
      if (field !== "_id" && !(field in combined)) {
        combined[field] = direction;
      }
    }
  }
  // One _id tie-breaker at the end, direction from the first criterion.
  combined._id = SORT_MAP[parts[0]]._id;
  return combined;
};

const buildPagination = (page, limit, total, hasNextPage) => ({
  page,
  limit,
  totalCars: total,
  totalPages: total == null ? null : Math.ceil(total / limit),
  // When the exact total was skipped (public page 2+), hasNextPage comes
  // from the limit+1 fetch. Otherwise keep the original total-based logic.
  hasNextPage:
    total == null ? Boolean(hasNextPage) : page < Math.ceil(total / limit),
  hasPrevPage: page > 1,
});

// Runs a paged query fetching one extra document, so hasNextPage is known
// without an exact count query. The extra doc is trimmed before returning.
const runPagedQuery = async (query, limit) => {
  const docs = await query.limit(limit + 1).lean();
  const hasNextPage = docs.length > limit;
  return { cars: hasNextPage ? docs.slice(0, limit) : docs, hasNextPage };
};

// sale_time sort for the USA Auction Cars page: earliest sale first,
// listings WITHOUT a sale time last. A plain find() sort cannot do
// nulls-last (ascending puts nulls first), so this sort goes through an
// aggregation that substitutes a far-future date for a missing saleTime.
// Same public projection as the find() path in filterCarsService (image
// URLs only, plus the USA auction fields) and the same limit+1 pagination
// contract as runPagedQuery.
const runSaleTimePagedQuery = async (filter, skip, limit) => {
  const docs = await Car.aggregate([
    { $match: filter },
    {
      $addFields: {
        _saleSort: {
          $ifNull: ["$saleTime", new Date("9999-12-31T00:00:00.000Z")],
        },
      },
    },
    { $sort: { _saleSort: 1, _id: 1 } },
    {
      $project: {
        title: 1,
        brand: 1,
        model: 1,
        year: 1,
        price: 1,
        currency: 1,
        mileage: 1,
        mileageUnit: 1,
        province: 1,
        city: 1,
        fuelType: 1,
        bodyType: 1,
        vin: 1,
        registrationNumber: 1,
        sellerPhone: 1,
        sellerWhatsapp: 1,
        "images.url": 1,
        featured: 1,
        isSold: 1,
        slug: 1,
        createdAt: 1,
        saleTime: 1,
        lotNumber: 1,
        directLink: 1,
        expenses: 1,
        expenseTotals: 1,
      },
    },
    { $skip: skip },
    { $limit: limit + 1 },
  ]);
  const hasNextPage = docs.length > limit;
  const page = hasNextPage ? docs.slice(0, limit) : docs;
  // _saleSort is a sort helper only   strip it before returning.
  return {
    cars: page.map(({ _saleSort, ...car }) => car),
    hasNextPage,
  };
};

// The exact total is only computed where the UI genuinely needs it:
// every admin request (arbitrary page jumps need totalPages) and public
// page 1 (the "X results" display; the infinite-scroll hook keeps page 1's
// value for later pages). Scroll requests skip the count entirely.
const needsExactTotal = (includeHidden, page) => includeHidden || page === 1;

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 10));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 11   Create car (ImageKit version)
// ─────────────────────────────────────────────────────────────────────────────

export const createCarService = async (
  carData,
  files = [],
  createdBy,
  cleanupOperationKey,
  creationOperationId,
  onUploaded,
  actor = null,
) => {
  // Backend listing-permission gate (not just UI): unverified sellers
  // cannot create listings at all; verified sellers' listings start
  // pending admin review. Superadmin listings publish as before.
  let reviewStatus = "approved";
  if (actor && isSellerRole(actor.role)) {
    const seller = await Admin.findById(actor._id).select(
      "role verificationStatus isActive",
    );
    const verified =
      seller &&
      (seller.verificationStatus === "verified" || seller.role === "manager");
    if (!seller || !seller.isActive || !verified) {
      throw new ApiError(
        403,
        "Your seller account is not verified yet. Complete your seller profile to get verified and start publishing vehicles.",
        [],
        "SELLER_NOT_VERIFIED",
      );
    }
    reviewStatus = "pending";
  }
  let images = [];
  try {
    images = await uploadManyToImageKit(files);
  } catch (error) {
    const failedCleanup = error.cleanup?.failed || [];
    if (failedCleanup.length && cleanupOperationKey) {
      const task = await createImageCleanupTask({
        operationKey: cleanupOperationKey,
        operation: "upload_rollback",
        images: failedCleanup.map(({ public_id }) => ({
          public_id,
          url: "https://placeholder.invalid/cleanup",
        })),
        lastError: error.message,
      });
      error.cleanupTaskId = task?._id;
    }
    throw error;
  }
  try {
    // Defense in depth: the route already rejected < MIN_IMAGES_TO_PUBLISH
    // files before any upload. This re-checks the images that were actually
    // uploaded and attached; being inside this try block means a failure here
    // rolls the uploads back like any other creation failure.
    const attached = countValidImages(images);
    if (attached < MIN_IMAGES_TO_PUBLISH) throw minImagesError(attached);

    // createdBy always comes from the authenticated JWT user (req.admin._id)
    //   it is never read from carData/client input. See car.controller.js.
    // Expense totals are ALWAYS recomputed server-side from the (normalized)
    // expenses and written after the carData spread, so a client-sent
    // expenseTotals object can never persist (see utils/expenseTotals.js
    // for the totals rule   winning bid counted exactly once).
    // Registration Number is always generated here, server-side, from the
    // atomic counter   a client-sent registrationNumber is discarded so
    // no admin/seller (or API caller) can pick, duplicate or reuse one.
    const {
      registrationNumber: _clientRegistrationNumber,
      reviewStatus: _clientReviewStatus,
      reviewReason: _clientReviewReason,
      reviewedBy: _clientReviewedBy,
      reviewedAt: _clientReviewedAt,
      createdBy: _clientCreatedBy,
      ...safeCarData
    } = carData;
    const registrationNumber = await nextRegistrationNumber();

    const car = await Car.create({
      ...safeCarData,
      registrationNumber,
      ...(safeCarData.expenses
        ? { expenses: normalizeExpenses(safeCarData.expenses) }
        : {}),
      expenseTotals: computeExpenseTotals(safeCarData.expenses),
      images,
      createdBy,
      reviewStatus,
      ...(creationOperationId && { creationOperationId }),
    });

    if (reviewStatus === "pending") {
      notifySuperadmins({
        type: "listing_pending_review",
        title: "New seller listing pending review",
        message: `A seller submitted "${car.title}" for review before publishing.`,
        link: "/admin/listings",
      }).catch(() => {});
    }

    // This is recovery metadata only. It must not delay the successful Car
    // response or turn a saved listing into a reported failure.
    if (onUploaded) {
      onUploaded(images).catch((metadataError) => {
        console.error(
          "[createCarService] Could not record uploaded images:",
          metadataError.message,
        );
      });
    }

    return car;
  } catch (error) {
    const cleanup = await deleteManyFromImageKit(images);
    if (cleanup.failed.length && cleanupOperationKey) {
      const task = await createImageCleanupTask({
        operationKey: cleanupOperationKey,
        operation: "upload_rollback",
        images,
        lastError: cleanup.failed.map((item) => item.error).join("; "),
      });
      error.cleanupTaskId = task?._id;
    }
    throw error;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 12   Get all visible cars (paginated + sorted)
// ─────────────────────────────────────────────────────────────────────────────
//
// SPONSORED VS COMMON LISTINGS   bug fix:
// Previously this had no `featured` filter at all, so a car marked
// Sponsored/Featured showed up here (the general/common listing   powers
// the homepage "recent" grid and, via getAdminCars, is also reused for the
// admin listing) AND in the dedicated Sponsored section
// (getFeaturedCarsService), duplicating it. The business rule is that a
// vehicle belongs to exactly one category at a time: the public path now
// explicitly excludes featured cars so they only ever appear via the
// Sponsored endpoint. The ADMIN path (includeHidden=true) intentionally
// does NOT exclude featured   admins/managers must see and manage every
// listing regardless of category.
// ─────────────────────────────────────────────────────────────────────────────
// FUNCTION REPLACEMENT   Backend/src/services/car.service.js
// Replace ONLY the getAllCarsService function with this version.
// Everything else in the file stays exactly as it is.
// ─────────────────────────────────────────────────────────────────────────────
export const getAllCarsService = async (
  query = {},
  includeHidden = false,
  admin = null,
) => {
  const { page, limit, skip } = parsePagination(query);
  const sortOption = resolveSortOption(query.sort);
  const filter = includeHidden
    ? {}
    : {
        isHidden: false,
        featured: { $ne: true },
        ...NOT_USA_AUCTION,
        ...PUBLIC_REVIEW_FILTER,
      };

  // Managers see ONLY their own listings   a new manager account starts
  // empty until the manager creates their first listing.
  if (isSellerRole(admin?.role)) {
    filter.createdBy = admin._id;
  }

  // Manage-listings filters (admin/… and manager/… list pages ONLY
  // never applied to the public list):
  //  - keyword: substring match on title / brand / model / province / VIN
  //    (case-insensitive); a 4-digit keyword is also tried as a model year
  //  - status: available | sold | hidden | featured
  if (includeHidden) {
    const keyword =
      typeof query.keyword === "string" ? query.keyword.trim() : "";
    if (keyword) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { title: regex },
        { brand: regex },
        { model: regex },
        { province: regex },
        { vin: regex },
        { registrationNumber: regex },
      ];
      // A 4-digit keyword is also tried as a model year (year is a Number
      // in the schema, so it needs an equality match, not the regex).
      if (/^\d{4}$/.test(keyword)) {
        filter.$or.push({ year: Number(keyword) });
      }
    }

    const status = typeof query.status === "string" ? query.status : "";
    if (status === "available") {
      filter.isSold = { $ne: true };
      filter.isHidden = { $ne: true };
    } else if (status === "sold") {
      filter.isSold = true;
    } else if (status === "hidden") {
      filter.isHidden = true;
    } else if (status === "featured") {
      filter.featured = true;
    } else if (status === "pending_review") {
      filter.reviewStatus = "pending";
    } else if (status === "rejected_review") {
      filter.reviewStatus = "rejected";
    }

    // Location filter for the Manage Listings pages (admin/… and
    // manager/…): e.g. province=USA Auction Cars returns only USA
    // auction listings. Same exact, case-insensitive matcher as the
    // public filter. Manager ownership (filter.createdBy above) still
    // applies on top, so managers only ever see their own listings.
    const province =
      typeof query.province === "string" ? query.province.trim() : "";
    if (province) {
      filter.province = buildProvinceFilter(province);
    }

    // Default Manage Listings view (no location selected) shows ordinary
    // listings only   USA Auction Cars live in their own admin view. This
    // is OPT-IN via excludeUsa so the dashboard (which fetches with no
    // params to compute totals over every listing) is unaffected, and a
    // province filter always wins over it (USA view included).
    if (!province && query.excludeUsa === "true") {
      Object.assign(filter, NOT_USA_AUCTION);
    }
  }

  // Public cards only need image URLs (carousel + photo-count badge);
  // public_id is only used for ImageKit deletion through admin endpoints,
  // which return full documents. Admin list views keep complete images.
  const imageField = includeHidden ? "images" : "images.url";

  const [pageResult, totalCars] = await Promise.all([
    runPagedQuery(
      Car.find(filter)
        .select(
          `title brand model year price currency mileage mileageUnit province city fuelType vin registrationNumber sellerPhone sellerWhatsapp ${imageField} featured isSold features slug createdAt isHidden reviewStatus reviewReason ${PUBLIC_AUCTION_FIELDS}`,
        )
        .sort(sortOption)
        .skip(skip),
      limit,
    ),
    needsExactTotal(includeHidden, page)
      ? Car.countDocuments(filter)
      : Promise.resolve(null),
  ]);

  return {
    cars: pageResult.cars,
    pagination: buildPagination(page, limit, totalCars, pageResult.hasNextPage),
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 13   Get single car by ID
// ─────────────────────────────────────────────────────────────────────────────

export const getCarByIdService = async (id) => {
  validateObjectId(id, "car ID");

  // Seller Information now lives directly on the car (sellerPhone/
  // sellerWhatsapp/sellerLocation   see car.model.js), so no populate is
  // needed to show it on the details page.
  const car = await Car.findOne({
    _id: id,
    isHidden: false,
    ...PUBLIC_REVIEW_FILTER,
  })
    .select("-__v")
    .lean();

  if (!car) throw new ApiError(404, "Car not found");
  return car;
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 14   Keyword search
// ─────────────────────────────────────────────────────────────────────────────

// Fields a keyword token may match. Values are stored in English, so
// common Pashto/Dari words for fuel, transmission, body type and colour
// are mapped to the stored English value below (spellings follow the
// frontend options translations, plus common variants).
const SEARCH_FIELDS = [
  "brand",
  "model",
  "province",
  "city",
  "title",
  "vin",
  "registrationNumber",
  "color",
  "fuelType",
  "transmission",
  "bodyType",
];

const SEARCH_SYNONYMS = {
  // Fuel
  پټرول: "Petrol",
  پطرول: "Petrol",
  gasoline: "Petrol",
  ډیزل: "Diesel",
  دیزل: "Diesel",
  هایبرډ: "Hybrid",
  هایبرید: "Hybrid",
  برقي: "Electric",
  برقی: "Electric",
  ګاز: "CNG",
  گاز: "CNG",
  // Transmission
  اتومات: "Automatic",
  اوتومات: "Automatic",
  اتوماتیک: "Automatic",
  دستي: "Manual",
  دستی: "Manual",
  // Body type
  سیډان: "Sedan",
  سیدان: "Sedan",
  هچبک: "Hatchback",
  کوپه: "Coupe",
  پکاپ: "Pickup",
  وان: "Van",
  واګن: "Wagon",
  واگن: "Wagon",
  کانورټیبل: "Convertible",
  کانورتیبل: "Convertible",
  // Colour
  سپین: "White",
  سفید: "White",
  تور: "Black",
  سیاه: "Black",
  "نقره\u200cيي": "Silver",
  "نقره\u200cای": "Silver",
  خړ: "Gray",
  خاکستری: "Gray",
  grey: "Gray",
  سور: "Red",
  سرخ: "Red",
  آبي: "Blue",
  آبی: "Blue",
  شین: "Green",
  سبز: "Green",
  ژېړ: "Yellow",
  زرد: "Yellow",
  نارنجي: "Orange",
  نارنجی: "Orange",
  نسواري: "Brown",
  نصواری: "Brown",
  طلایي: "Gold",
  طلایی: "Gold",
  ارغواني: "Purple",
  بنفش: "Purple",
  ګلابي: "Pink",
  گلابی: "Pink",
  عنابي: "Maroon",
  عنابی: "Maroon",
  کریمي: "Cream",
  کرمی: "Cream",
};

const escapeSearchToken = (token) =>
  token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// One token matches if it appears (partial, case-insensitive) in any
// searchable field, if its Pashto/Dari synonym's English value appears,
// or   for a 4-digit token   if it equals the model year (year is a
// Number in the schema, so it needs an equality match, not the regex).
// A VIN is just another field here, so full and partial VINs still match.
const buildTokenFilter = (token) => {
  const terms = [token];
  const synonym = SEARCH_SYNONYMS[token.toLowerCase()];
  if (synonym) terms.push(synonym);

  const $or = terms.flatMap((term) => {
    const regex = new RegExp(escapeSearchToken(term), "i");
    return SEARCH_FIELDS.map((field) => ({ [field]: regex }));
  });
  if (/^\d{4}$/.test(token)) {
    $or.push({ year: Number(token) });
  }
  return { $or };
};

// Tab-scoped search: the mobile search bar sends the selected category
// tab so results never leak in from another category. Unknown/absent
// category keeps the original all-catalog behaviour (USA Auction Cars
// excluded, as on All Cars); the usa-auction scope is the one place
// USA listings are searchable, matching their dedicated page.
const SEARCH_CATEGORY_PROVINCES = {
  imported: [LOCATION_AFGHANISTAN],
  dubai: [LOCATION_DUBAI],
  "on-the-way": [
    LOCATION_ON_THE_WAY.AMERICA_TO_HERAT,
    LOCATION_ON_THE_WAY.DUBAI_TO_HERAT,
  ],
  "usa-auction": [LOCATION_USA_AUCTION],
};

export const searchCarsService = async (query = {}) => {
  const { keyword = "", category = "" } = query;
  const { page, limit, skip } = parsePagination(query);

  if (!keyword.trim()) throw new ApiError(400, "Search keyword is required");

  // Every word must match somewhere (AND across words, OR across
  // fields), so "Toyota Corolla 2022 Herat" finds the car even though
  // each word lives in a different field. Capped so a pasted paragraph
  // cannot build an unbounded query.
  const tokens = keyword.trim().split(/\s+/).slice(0, 8);
  const categoryProvinces = SEARCH_CATEGORY_PROVINCES[category];
  const filter = {
    isHidden: false,
    ...PUBLIC_REVIEW_FILTER,
    // Sponsored cars ARE included: the search page has no sponsored row
    // to duplicate, and excluding them made an exact search for a
    // sponsored car return nothing. USA Auction Cars stay excluded
    // unless the USA Auction tab scope asks for them explicitly.
    ...(categoryProvinces
      ? { province: { $in: categoryProvinces } }
      : NOT_USA_AUCTION),
    $and: tokens.map(buildTokenFilter),
  };

  const [pageResult, totalCars] = await Promise.all([
    runPagedQuery(
      Car.find(filter)
        .select(
          `title brand model year price currency mileage mileageUnit province city fuelType vin registrationNumber sellerPhone sellerWhatsapp images.url featured isSold slug createdAt ${PUBLIC_AUCTION_FIELDS}`,
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip),
      limit,
    ),
    needsExactTotal(false, page)
      ? Car.countDocuments(filter)
      : Promise.resolve(null),
  ]);

  return {
    cars: pageResult.cars,
    pagination: buildPagination(page, limit, totalCars, pageResult.hasNextPage),
    keyword,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 15   Dynamic filtering
// ─────────────────────────────────────────────────────────────────────────────

export const filterCarsService = async (query = {}) => {
  const {
    brand,
    model,
    province,
    fuelType,
    bodyType,
    transmission,
    condition,
    color,
    registrationNumber,
    engineCC,
    minPrice,
    maxPrice,
    minYear,
    maxYear,
    minMileage,
    maxMileage,
  } = query;

  const { page, limit, skip } = parsePagination(query);
  const sortOption = resolveSortOption(query.sort);
  // Excludes featured/sponsored cars   same "exactly one category" rule as
  // getAllCarsService (see comment there for the full bug explanation).
  const filter = {
    isHidden: false,
    ...PUBLIC_REVIEW_FILTER,
    ...(query.includeFeatured === "true" ? {} : { featured: { $ne: true } }),
  };

  if (brand)
    filter.brand = new RegExp(
      brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
  if (model)
    filter.model = new RegExp(
      model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
  if (province === LOCATION_AFGHANISTAN) {
    filter.province = { $in: PROVINCES };
  } else if (province) {
    filter.province = buildProvinceFilter(province);
  }
  // No province filter given → ordinary surfaces only: USA Auction Cars
  // listings are excluded (they live on /usa-auction-cars, reached by
  // passing province=USA Auction Cars explicitly). Do NOT change
  // Dubai/On-The-Way behaviour   those values still match exactly as today.
  else Object.assign(filter, NOT_USA_AUCTION);
  if (registrationNumber) {
    // Exact match on the canonical form, so "SAF-1", "saf000001" and
    // "1" all find SAF-000001. An unrecognisable value matches nothing
    // rather than silently returning every car.
    filter.registrationNumber =
      normalizeRegistrationNumber(registrationNumber) ?? "__no_match__";
  }
  if (fuelType) filter.fuelType = fuelType;
  if (bodyType) filter.bodyType = bodyType;
  if (transmission) filter.transmission = transmission;
  if (condition) filter.condition = condition;
  if (color)
    filter.color = new RegExp(
      `^${color.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      "i",
    );

  // engineCC is a plain Number field (not a Mongoose enum   see car.model.js),
  // so validate it as a finite, non-negative number before it ever reaches
  // the MongoDB query rather than trusting the raw query string.
  if (engineCC !== undefined && engineCC !== "") {
    const parsedEngineCC = Number(engineCC);
    if (Number.isFinite(parsedEngineCC) && parsedEngineCC >= 0) {
      filter.engineCC = parsedEngineCC;
    }
  }

  if (minPrice || maxPrice) {
    filter.price = {};
    if (minPrice) filter.price.$gte = Number(minPrice);
    if (maxPrice) filter.price.$lte = Number(maxPrice);
  }

  if (minYear || maxYear) {
    filter.year = {};
    if (minYear) filter.year.$gte = Number(minYear);
    if (maxYear) filter.year.$lte = Number(maxYear);
  }

  if (minMileage || maxMileage) {
    filter.mileage = {};
    if (minMileage) filter.mileage.$gte = Number(minMileage);
    if (maxMileage) filter.mileage.$lte = Number(maxMileage);
  }

  const [pageResult, totalCars] = await Promise.all([
    query.sort === "sale_time"
      ? runSaleTimePagedQuery(filter, skip, limit)
      : runPagedQuery(
          Car.find(filter)
            .select(
              `title brand model year price currency mileage mileageUnit province city fuelType bodyType vin registrationNumber sellerPhone sellerWhatsapp images.url featured isSold slug createdAt ${PUBLIC_AUCTION_FIELDS}`,
            )
            .sort(sortOption)
            .skip(skip),
          limit,
        ),
    needsExactTotal(false, page)
      ? Car.countDocuments(filter)
      : Promise.resolve(null),
  ]);

  return {
    cars: pageResult.cars,
    pagination: buildPagination(page, limit, totalCars, pageResult.hasNextPage),
    appliedFilters: filter,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 18   Similar cars recommendation
// ─────────────────────────────────────────────────────────────────────────────

export const getSimilarCarsService = async (id) => {
  validateObjectId(id, "car ID");

  const source = await Car.findOne({
    _id: id,
    isHidden: false,
    ...PUBLIC_REVIEW_FILTER,
  })
    .select("model province")
    .lean();

  if (!source) throw new ApiError(404, "Car not found");

  // Similar = same model only. No brand, price band, or other attributes.
  // USA Auction Cars listings are only similar to other USA auction
  // listings; ordinary listings never recommend a USA auction car.
  const filter = {
    isHidden: false,
    ...PUBLIC_REVIEW_FILTER,
    featured: { $ne: true }, // don't recommend a sponsored car as a "similar" one   keeps categories separate
    _id: { $ne: source._id },
    model: source.model,
    ...(source.province === LOCATION_USA_AUCTION
      ? { province: LOCATION_USA_AUCTION }
      : NOT_USA_AUCTION),
  };

  const cars = await Car.find(filter)
    .select(
      `title brand model year price currency mileage mileageUnit province city fuelType vin registrationNumber sellerPhone sellerWhatsapp images.url featured isSold slug ${PUBLIC_AUCTION_FIELDS}`,
    )
    .limit(6)
    .lean();

  return { cars, source: { model: source.model } };
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 19   Feature & hide car (admin toggles)
// ─────────────────────────────────────────────────────────────────────────────

export const toggleFeatureCarService = async (id) => {
  validateObjectId(id, "car ID");

  const car = await Car.findById(id).select("featured");
  if (!car) throw new ApiError(404, "Car not found");

  const updated = await Car.findByIdAndUpdate(
    id,
    { $set: { featured: !car.featured } },
    { new: true, select: "title featured isHidden" },
  ).lean();

  return updated;
};

const HIDE_TOGGLE_SELECT = "title featured isHidden";

// Hiding is never gated. Un-hiding IS the publication boundary for an
// existing listing (hidden → visible), so it requires MIN_IMAGES_TO_PUBLISH
// valid attached images. The final write re-checks the image count
// atomically in the same query, so an image removed between our read and
// the update cannot slip a short listing through.
export const toggleHideCarService = async (id) => {
  validateObjectId(id, "car ID");

  const car = await Car.findById(id).select("isHidden images");
  if (!car) throw new ApiError(404, "Car not found");

  if (!car.isHidden) {
    return Car.findByIdAndUpdate(
      id,
      { $set: { isHidden: true } },
      { new: true, select: HIDE_TOGGLE_SELECT },
    ).lean();
  }

  const validCount = countValidImages(car.images);
  if (validCount < MIN_IMAGES_TO_PUBLISH) throw minImagesError(validCount);

  const updated = await Car.findOneAndUpdate(
    {
      _id: id,
      isHidden: true,
      [`images.${MIN_IMAGES_TO_PUBLISH - 1}`]: { $exists: true },
    },
    { $set: { isHidden: false } },
    { new: true, select: HIDE_TOGGLE_SELECT },
  ).lean();
  if (updated) return updated;

  // The guarded update matched nothing: the listing changed after our read.
  const fresh = await Car.findById(id).select(HIDE_TOGGLE_SELECT + " images");
  if (!fresh) throw new ApiError(404, "Car not found");
  if (!fresh.isHidden) return fresh.toObject(); // someone else already published it
  const freshCount = countValidImages(fresh.images);
  if (freshCount < MIN_IMAGES_TO_PUBLISH) throw minImagesError(freshCount);
  throw new ApiError(
    409,
    "Listing changed while publishing. Please try again.",
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// SOLD VEHICLE INDICATOR   Admin/Manager toggle
// ─────────────────────────────────────────────────────────────────────────────

export const toggleSoldCarService = async (id, admin = null) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);

  const car = await Car.findById(id).select("isSold");
  if (!car) throw new ApiError(404, "Car not found");

  const updated = await Car.findByIdAndUpdate(
    id,
    { $set: { isSold: !car.isSold } },
    { new: true, select: "title isSold isHidden featured" },
  ).lean();

  return updated;
};

// ─────────────────────────────────────────────────────────────────────────────
// VEHICLE FEATURES SYSTEM   Admin/Manager update
// ─────────────────────────────────────────────────────────────────────────────
// Values already validated against VEHICLE_FEATURES by validateUpdateFeatures
// (car.validator.js) before this ever runs   this service just persists them.
export const updateCarFeaturesService = async (
  id,
  features = [],
  admin = null,
) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);

  const car = await Car.findById(id).select("_id");
  if (!car) throw new ApiError(404, "Car not found");

  const updated = await Car.findByIdAndUpdate(
    id,
    {
      $set: {
        features,
        ...(admin && isSellerRole(admin.role)
          ? { reviewStatus: "pending", reviewReason: "" }
          : {}),
      },
    },
    { new: true, select: "title features" },
  ).lean();

  return updated;
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN/MANAGER   full listing edit
// ─────────────────────────────────────────────────────────────────────────────

// Admin fetch of a single listing INCLUDING hidden ones (the public
// getCarByIdService deliberately excludes hidden listings). Used to prefill
// the Edit Vehicle form.
export const getAdminCarByIdService = async (id, admin = null) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);
  const car = await Car.findById(id).select("-__v").lean();
  if (!car) throw new ApiError(404, "Car not found");
  return car;
};

// Fields an admin may change through PATCH /api/cars/:id. Images, featured,
// isHidden, isSold, slug and createdBy are intentionally NOT editable here
// they have their own dedicated, separately guarded endpoints.
const EDITABLE_CAR_FIELDS = [
  "title",
  "brand",
  "model",
  "year",
  "price",
  "currency",
  "province",
  "city",
  "mileage",
  "mileageUnit",
  "fuelType",
  "bodyType",
  "transmission",
  "condition",
  "engineCC",
  "cylinders",
  "color",
  "vin",
  "sellerPhone",
  "sellerWhatsapp",
  "sellerLocation",
  "description",
  "importedDate",
  // USA Auction Cars   edited like any other listing field. `expenses` is
  // handled separately below (whole-object replace, like `features`).
  "saleTime",
  "lotNumber",
  "directLink",
  "titleType",
  "auctionProvider",
  "engineType",
  "interiorColor",
  "address",
];

// An empty string means "clear this optional value".
const CLEARABLE_CAR_FIELDS = new Set([
  "city",
  "fuelType",
  "bodyType",
  "transmission",
  "engineCC",
  "cylinders",
  "color",
  "vin",
  "sellerPhone",
  "sellerWhatsapp",
  "sellerLocation",
  "description",
  "importedDate",
  "lotNumber",
  "directLink",
  "saleTime",
  "titleType",
  "auctionProvider",
  "engineType",
  "interiorColor",
  "address",
]);

export const updateCarService = async (id, data = {}, admin = null) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);

  const car = await Car.findById(id);
  if (!car) throw new ApiError(404, "Car not found");

  // Only fields that were actually sent are touched, so omitted fields (and
  // images/status flags) are never reset. Using document.save() (rather than
  // an update query) keeps the schema validators, setters and the slug
  // pre-save hook in play, and Mongoose only writes the modified paths   so
  // a concurrent image change is not overwritten.
  for (const key of EDITABLE_CAR_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
    const value = data[key];

    if (value === "" || value === null) {
      if (CLEARABLE_CAR_FIELDS.has(key)) car.set(key, undefined);
      else if (key === "mileage") car.set(key, 0); // schema default
      continue; // required fields are never blanked
    }
    car.set(key, value);
  }

  if (Array.isArray(data.features)) {
    car.features = [...new Set(data.features)];
  }

  // USA Auction Cars expenses: whole-object replace when sent (same pattern
  // as `features` above). The totals are then recomputed from whatever the
  // listing now stores   including when expenses were NOT sent, so a
  // listing whose stored expenses predate the totals field still gets
  // correct totals on its next edit. Edit mode never applies the global
  // defaults: only the values the admin actually saved are used.
  if (data.expenses && typeof data.expenses === "object") {
    car.expenses = normalizeExpenses(data.expenses);
  }
  const storedExpenses =
    car.expenses && typeof car.expenses.toObject === "function"
      ? car.expenses.toObject()
      : car.expenses;
  car.expenseTotals = computeExpenseTotals(storedExpenses);

  // Seller edits return the listing to admin review before it is
  // public again (admin edits keep the current review state).
  if (admin && isSellerRole(admin.role)) {
    car.reviewStatus = "pending";
    car.reviewReason = "";
  }

  await car.save();

  const updated = car.toObject();
  delete updated.__v;
  return updated;
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN/MANAGER IMAGE EDITING   add and remove images on an existing listing
// ─────────────────────────────────────────────────────────────────────────────

// Cheap pre-flight used by the controller BEFORE uploading to ImageKit, so an
// over-limit request fails fast without spending upload quota. It is only an
// early exit   addCarImagesService below re-enforces the cap atomically.
export const assertCanAddImagesService = async (
  id,
  incomingCount,
  admin = null,
) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);
  const car = await Car.findById(id).select("images").lean();
  if (!car) throw new ApiError(404, "Car not found");
  const current = car.images?.length || 0;
  if (current + incomingCount > MAX_CAR_IMAGES) {
    throw maxImagesError(current, incomingCount);
  }
};

// Adds newly-uploaded images to a car's existing image list. The cap counts
// the images already attached (existing + new <= MAX_CAR_IMAGES), and is
// enforced inside the update filter itself so concurrent or repeated
// requests cannot push the total past the limit.
export const addCarImagesService = async (id, newImages = [], admin = null) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);

  const car = await Car.findById(id).select("images");
  if (!car) throw new ApiError(404, "Car not found");

  if (car.images.length + newImages.length > MAX_CAR_IMAGES) {
    throw maxImagesError(car.images.length, newImages.length);
  }

  const updated = await Car.findOneAndUpdate(
    {
      _id: id,
      $expr: {
        $lte: [
          { $size: { $ifNull: ["$images", []] } },
          MAX_CAR_IMAGES - newImages.length,
        ],
      },
    },
    {
      $push: { images: { $each: newImages } },
      ...(admin && isSellerRole(admin.role)
        ? { $set: { reviewStatus: "pending", reviewReason: "" } }
        : {}),
    },
    { new: true, runValidators: true, select: "title images" },
  ).lean();

  if (!updated) {
    // Lost a race with another add   report the real, current numbers.
    const fresh = await Car.findById(id).select("images").lean();
    if (!fresh) throw new ApiError(404, "Car not found");
    throw maxImagesError(fresh.images?.length || 0, newImages.length);
  }

  return updated;
};

// Removes a single image by its ImageKit public_id   deletes it from
// ImageKit AND from the car document. The database is changed only after
// ImageKit confirms deletion, so a transient ImageKit failure can be retried
// without losing the reference to the file.
export const removeCarImageService = async (id, publicId) => {
  validateObjectId(id, "car ID");

  const car = await Car.findById(id).select("images");
  if (!car) throw new ApiError(404, "Car not found");

  const target = car.images.find((img) => img.public_id === publicId);
  if (!target) return car;

  const cleanup = await deleteManyFromImageKit([target]);
  if (cleanup.failed.length) {
    await createImageCleanupTask({
      operationKey: `image-delete:${id}:${publicId}`,
      operation: "image_delete",
      carId: id,
      imagePublicId: publicId,
      images: [target],
      lastError: cleanup.failed[0].error,
    });
    throw new ApiError(
      503,
      "Image deletion is pending because ImageKit did not confirm cleanup",
    );
  }

  let updated;
  try {
    updated = await Car.findByIdAndUpdate(
      id,
      { $pull: { images: { public_id: publicId } } },
      { new: true, select: "title images" },
    ).lean();
  } catch (error) {
    await createImageCleanupTask({
      operationKey: `image-delete:${id}:${publicId}`,
      operation: "image_delete",
      carId: id,
      imagePublicId: publicId,
      images: [target],
      lastError: error.message,
    });
    throw error;
  }

  return updated;
};

export const replaceCarImagesService = async (id, newImages = []) => {
  validateObjectId(id, "car ID");
  const car = await Car.findById(id).select("images");
  if (!car) throw new ApiError(404, "Car not found");
  if (!newImages.length || newImages.length > MAX_CAR_IMAGES) {
    throw new ApiError(400, `Provide between 1 and ${MAX_CAR_IMAGES} images`);
  }

  const oldImages = car.images;
  const updated = await Car.findByIdAndUpdate(
    id,
    { $set: { images: newImages } },
    { new: true, runValidators: true, select: "title images" },
  ).lean();

  const cleanup = await deleteManyFromImageKit(oldImages);
  for (const failed of cleanup.failed) {
    await createImageCleanupTask({
      operationKey: `image-replace:${id}:${failed.public_id}`,
      operation: "image_delete",
      carId: id,
      imagePublicId: failed.public_id,
      images: oldImages.filter((image) => image.public_id === failed.public_id),
      lastError: failed.error,
    });
  }
  return updated;
};

// Reorders a car's images to match the given list of public_ids (the new
// display order). Every existing public_id must be present exactly once
// this only reorders, it never adds/drops images (use the add/remove
// endpoints for that), which keeps the operation unambiguous.
export const reorderCarImagesService = async (
  id,
  orderedPublicIds = [],
  admin = null,
) => {
  validateObjectId(id, "car ID");
  await assertSellerOwnsCar(admin, id);

  const car = await Car.findById(id).select("images");
  if (!car) throw new ApiError(404, "Car not found");

  const currentIds = car.images.map((img) => img.public_id);
  const sameSet =
    currentIds.length === orderedPublicIds.length &&
    currentIds.every((id) => orderedPublicIds.includes(id));

  if (!sameSet) {
    throw new ApiError(
      400,
      "Reorder list must contain exactly the car's existing images",
    );
  }

  const byId = new Map(car.images.map((img) => [img.public_id, img]));
  const reordered = orderedPublicIds.map((pid) => byId.get(pid));

  const updated = await Car.findByIdAndUpdate(
    id,
    {
      $set: {
        images: reordered,
        ...(admin && isSellerRole(admin.role)
          ? { reviewStatus: "pending", reviewReason: "" }
          : {}),
      },
    },
    { new: true, select: "title images" },
  ).lean();

  return updated;
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 20   Featured cars (optimized homepage query)
// ─────────────────────────────────────────────────────────────────────────────

export const getFeaturedCarsService = async (limitNum = 8, province = "") => {
  const filter = {
    isHidden: false,
    featured: true,
    ...NOT_USA_AUCTION,
    ...PUBLIC_REVIEW_FILTER,
  };

  if (province === LOCATION_AFGHANISTAN) {
    filter.province = { $in: PROVINCES };
  } else if (province) {
    filter.province = buildProvinceFilter(province);
  }

  const cars = await Car.find(filter)
    .select(
      `title brand model year price currency mileage mileageUnit province city fuelType vin registrationNumber sellerPhone sellerWhatsapp images.url featured isSold slug ${PUBLIC_AUCTION_FIELDS}`,
    )
    .sort({ createdAt: -1 })
    .limit(limitNum)
    .lean();

  return { cars };
};

// ─────────────────────────────────────────────────────────────────────────────
// Car dropdown options   single source of truth is car.constants.js.
// Powers GET /api/cars/options so the frontend never hardcodes these lists.
// ─────────────────────────────────────────────────────────────────────────────

export const getCarOptionsService = () => ({
  brands: CAR_BRANDS,
  modelsByBrand: CAR_MODELS_BY_BRAND,
  // Full flat list (Afghan provinces/cities + special locations)   kept for
  // any existing consumer that just wants "every selectable location" as
  // one list (e.g. the Province filter in FilterPanel).
  provinces: LOCATIONS,
  // Same values, grouped   used by the Create/Edit Listing Location
  // dropdown to show Afghan provinces separately from the Dubai Cars/On
  // The Way categories via <optgroup>.
  locationGroups: {
    provinces: PROVINCES,
    specialLocations: SPECIAL_LOCATIONS,
  },
  years: getCarYears(),
  engineCC: ENGINE_CC_OPTIONS,
  fuelTypes: Object.values(FUEL_TYPE),
  bodyTypes: Object.values(BODY_TYPE),
  transmissions: Object.values(TRANSMISSION),
  conditions: Object.values(CONDITION),
  featureGroups: FEATURE_GROUPS,
  features: VEHICLE_FEATURES,
  currencies: CURRENCIES,
  mileageUnits: MILEAGE_UNITS,
  // Additive: lets the admin UI mirror the backend image rules exactly.
  imageLimits: { min: MIN_IMAGES_TO_PUBLISH, max: MAX_CAR_IMAGES },
});

// ─────────────────────────────────────────────────────────────────────────────
// Delete car (removes images from ImageKit then deletes DB record)
// ─────────────────────────────────────────────────────────────────────────────

export const deleteCarService = async (id) => {
  validateObjectId(id, "car ID");

  const car = await Car.findById(id);
  if (!car) return { deleted: false };

  const cleanup = await deleteManyFromImageKit(car.images);
  if (cleanup.failed.length) {
    await createImageCleanupTask({
      operationKey: `listing-delete:${id}`,
      operation: "listing_delete",
      carId: id,
      images: car.images,
      lastError: cleanup.failed.map((item) => item.error).join("; "),
    });
    throw new ApiError(
      503,
      "Listing deletion is pending because ImageKit cleanup did not complete",
    );
  }

  try {
    await Car.findByIdAndDelete(id);
  } catch (error) {
    await createImageCleanupTask({
      operationKey: `listing-delete:${id}`,
      operation: "listing_delete",
      carId: id,
      images: car.images,
      lastError: error.message,
    });
    throw error;
  }
  return { deleted: true };
};

// Backward-compatible name (older imports/tests).
export const assertManagerOwnsCar = assertSellerOwnsCar;

// ─── Admin listing review ──────────────────────────────────────────────
// Approve -> public (subject to isHidden). Reject -> stays non-public
// with a required reason; the seller can edit (back to pending) and
// resubmit. Every decision notifies the seller and is activity-logged.
export const reviewCarService = async (admin, id, decision, reason = "") => {
  validateObjectId(id, "car ID");
  if (!["approve", "reject"].includes(decision)) {
    throw new ApiError(400, "Invalid listing review decision");
  }
  const cleanReason = String(reason || "").trim();
  if (decision === "reject" && !cleanReason) {
    throw new ApiError(400, "A reason is required when rejecting a listing.");
  }
  const car = await Car.findById(id);
  if (!car) throw new ApiError(404, "Car not found");
  car.reviewStatus = decision === "approve" ? "approved" : "rejected";
  car.reviewReason = decision === "approve" ? "" : cleanReason;
  car.reviewedBy = admin._id;
  car.reviewedAt = new Date();
  await car.save();

  if (car.createdBy && String(car.createdBy) !== String(admin._id)) {
    await notifyUser({
      recipient: car.createdBy,
      type: decision === "approve" ? "listing_approved" : "listing_rejected",
      title: decision === "approve" ? "Listing approved" : "Listing rejected",
      message:
        decision === "approve"
          ? `Your listing "${car.title}" was approved and is now published.`
          : `Your listing "${car.title}" was rejected. Reason: ${cleanReason}`,
      link: "/seller/listings",
      email: true,
    });
  }
  await logActivity({
    actor: admin._id,
    actorRole: admin.role,
    action: decision === "approve" ? "listing.approved" : "listing.rejected",
    targetType: "listing",
    targetId: car._id,
    details: cleanReason || `Listing "${car.title}" approved`,
  });
  const result = car.toObject();
  delete result.__v;
  return result;
};
