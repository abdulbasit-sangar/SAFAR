// USA Auction Cars   service layer.
//
// DESIGN DECISIONS (owner's §18 questions were unanswered at build time;
// these are safe defaults, documented here, NOT final policy):
//  - Guests MAY submit requests without an account (no customer accounts
//    exist; favorites are deviceId-based). Requests are NOT visible to all
//    managers: a manager sees only requests for vehicles they created
//    (same ownership rule as cars   assertManagerOwnsCar in car.service.js:
//    superadmin exempt, manager only own createdBy, legacy no-createdBy =
//    superadmin-only). Superadmin sees everything.
//  - Quotation currency is USD only in this phase; FX fields exist on
//    quotation lines but stay null unless an admin supplies rate + source
//    + timestamp.
//  - No payment processing, no notifications (no email/SMS service is
//    configured for this), no Copart/IAAI scraping or API, no automated
//    bidding. Admins enter vehicles manually; images are admin-uploaded
//    authorized images only (never scraped). Source URL is shown publicly
//    ONLY if an admin entered it and it is http(s).
//  - VIN: stored in full, admin-only. Public responses expose only the
//    last 4 digits (vinLast4), or null when no VIN is stored.
//  - Auction statuses: upcoming, live, ended, postponed, cancelled,
//    unknown. Publication: draft, published, hidden, archived.
//  - Money: integer minor units (cents) everywhere; totals are computed
//    server-side by summing integer cents. The SAFAR fee is a quotation
//    line (category "safar_service_fee") that must equal the configured
//    fee (AUCTION_SERVICE_FEE_CENTS, default 20000 = USD 200); it is
//    never auto-marked paid.
//  - Vehicles with any request can never be hard-deleted (409)   archive
//    them instead, so request/quotation/bid history is preserved.
//  - Image cleanup: the ImageCleanupTask worker is Car-specific (its
//    pre-delete reference check queries the Car collection), so it is NOT
//    reused for auction images. Auction image deletes are best-effort via
//    deleteFromImageKit with an error log on failure.
import mongoose from "mongoose";
import imagekit from "../config/imagekit.js";
import AuctionVehicle from "../models/auctionVehicle.model.js";
import AuctionRequest from "../models/auctionRequest.model.js";
import AuctionQuotation from "../models/auctionQuotation.model.js";
import AuctionBidRecord from "../models/auctionBidRecord.model.js";
import AuctionShipment from "../models/auctionShipment.model.js";
import { deleteManyFromImageKit } from "../middlewares/upload.middleware.js";
import { ApiError } from "../utils/apiHelpers.js";
import {
  AUCTION_SORT_MAP,
  REQUEST_DEDUPE_WINDOW_MS,
  MAX_AUCTION_IMAGES,
  getSafarServiceFee,
} from "../constants/auction.constants.js";
import {
  sumLineCents,
  validateSafarFeeLines,
  canPlaceBid,
  vinLast4,
  hashAuctionRequest,
} from "../utils/auctionMoney.js";
import {
  isPublicationTransitionAllowed,
  isRequestTransitionAllowed,
} from "../validators/auction.validator.js";

export const validateObjectId = (id, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}: ${id}`);
  }
};

// ─── Pagination helpers (same shape as car.service.js) ──────────────────────
const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 10));
  return { page, limit, skip: (page - 1) * limit };
};

const buildPagination = (page, limit, total, hasNextPage) => ({
  page,
  limit,
  totalVehicles: total,
  totalCars: total, // alias: shared Pagination component reads totalPages only
  totalPages: total == null ? null : Math.ceil(total / limit),
  hasNextPage:
    total == null ? Boolean(hasNextPage) : page < Math.ceil(total / limit),
  hasPrevPage: page > 1,
});

const runPagedQuery = async (query, limit) => {
  const docs = await query.limit(limit + 1).lean();
  const hasNextPage = docs.length > limit;
  return { docs: hasNextPage ? docs.slice(0, limit) : docs, hasNextPage };
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ─── Manager ownership (same rule as cars) ───────────────────────────────────
export const assertManagerOwnsAuctionVehicle = async (admin, id) => {
  if (!admin || !(admin.role === "seller" || admin.role === "manager")) return;
  validateObjectId(id, "auction vehicle ID");
  const vehicle = await AuctionVehicle.findById(id).select("createdBy").lean();
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  if (!vehicle.createdBy || String(vehicle.createdBy) !== String(admin._id)) {
    throw new ApiError(403, "You can only manage your own auction vehicles");
  }
};

// A manager may touch a request only when they created the request's vehicle.
export const assertManagerOwnsAuctionRequest = async (admin, requestDoc) => {
  if (!admin || !(admin.role === "seller" || admin.role === "manager")) return;
  const vehicle = await AuctionVehicle.findById(requestDoc.vehicle)
    .select("createdBy")
    .lean();
  if (!vehicle?.createdBy || String(vehicle.createdBy) !== String(admin._id)) {
    throw new ApiError(
      403,
      "You can only manage requests for your own auction vehicles",
    );
  }
};

const requestVehicleFilter = async (admin) => {
  if (!admin || !(admin.role === "seller" || admin.role === "manager"))
    return null;
  const own = await AuctionVehicle.find({ createdBy: admin._id })
    .select("_id")
    .lean();
  return { vehicle: { $in: own.map((v) => v._id) } };
};

// ─── Public projection ───────────────────────────────────────────────────────
// Public responses NEVER include: vin (full), adminNotes, createdBy,
// history, internal fields. They DO include vinLast4 and, when an admin
// entered a valid http(s) source URL, that URL.
const PUBLIC_VEHICLE_FIELDS =
  "slug make model year trim lotNumber provider sourceUrl location auctionAt auctionTimezone auctionStatus currentBidCents currentBidCurrency reserveCents reserveCurrency mileage mileageUnit odometerStatus engine transmission fuel drivetrain bodyStyle exteriorColor titleType primaryDamage secondaryDamage runAndDrive keys description conditionNotes images publicationStatus currentQuotationId createdAt updatedAt";

export const toPublicVehicle = (doc) => {
  if (!doc) return null;
  const vehicle = { ...doc };
  const rawSource = vehicle.sourceUrl;
  vehicle.sourceUrl =
    typeof rawSource === "string" && /^https?:\/\//i.test(rawSource)
      ? rawSource
      : null;
  vehicle.vinLast4 = vinLast4(doc.vin);
  delete vehicle.vin;
  delete vehicle.adminNotes;
  delete vehicle.createdBy;
  delete vehicle.history;
  return vehicle;
};

// ─── Auction image upload (folder "/auctions") ──────────────────────────────
// uploadManyToImageKit in upload.middleware.js hardcodes folder "/cars" for
// the car flow and must not change, so auction uploads have their own small
// variant here with the same all-or-nothing contract (bounded concurrency,
// rollback of landed uploads on failure).
const IMAGEKIT_UPLOAD_TIMEOUT_MS = 30_000;
const UPLOAD_CONCURRENCY = 5;

const uploadOneAuctionImage = async (file) => {
  const safeName = `auction_${Date.now()}_${Math.round(Math.random() * 1e6)}`;
  const ext = file.mimetype.split("/")[1];
  const result = await Promise.race([
    imagekit.upload({
      file: file.buffer,
      fileName: `${safeName}.${ext}`,
      folder: "/auctions",
      useUniqueFileName: false,
      tags: ["auction", "marketplace"],
    }),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("ImageKit upload timed out")),
        IMAGEKIT_UPLOAD_TIMEOUT_MS,
      ),
    ),
  ]);
  if (!result?.url || !result?.fileId) {
    throw new ApiError(502, "ImageKit returned an incomplete upload result");
  }
  return { url: result.url, public_id: result.fileId };
};

export const uploadAuctionImages = async (files = []) => {
  const settled = [];
  for (let i = 0; i < files.length; i += UPLOAD_CONCURRENCY) {
    const batch = files.slice(i, i + UPLOAD_CONCURRENCY);
    const results = await Promise.allSettled(batch.map(uploadOneAuctionImage));
    settled.push(...results);
    if (results.some((r) => r.status === "rejected")) break;
  }
  const uploaded = settled
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);
  const failed = settled.find((r) => r.status === "rejected");
  if (failed) {
    await deleteManyFromImageKit(uploaded);
    throw failed.reason;
  }
  return uploaded;
};

// Best-effort ImageKit delete for auction images (see module docblock:
// the Car-specific cleanup worker is not reused here).
const deleteAuctionImagesBestEffort = async (images = []) => {
  if (!images.length) return;
  const cleanup = await deleteManyFromImageKit(images);
  for (const failed of cleanup.failed) {
    console.error(
      `[auction] ImageKit delete failed for ${failed.public_id}: ${failed.error}`,
    );
  }
};

// ─── Public: list + detail ───────────────────────────────────────────────────
const buildPublicFilter = (query = {}) => {
  const filter = { publicationStatus: "published" };
  if (query.keyword) {
    const regex = new RegExp(escapeRegex(query.keyword.trim()), "i");
    filter.$or = [{ make: regex }, { model: regex }, { lotNumber: regex }];
  }
  if (query.make) filter.make = new RegExp(`^${escapeRegex(query.make)}$`, "i");
  if (query.model) filter.model = new RegExp(escapeRegex(query.model), "i");
  if (query.yearFrom || query.yearTo) {
    filter.year = {};
    if (query.yearFrom) filter.year.$gte = Number(query.yearFrom);
    if (query.yearTo) filter.year.$lte = Number(query.yearTo);
  }
  if (query.state) {
    filter["location.state"] = new RegExp(`^${escapeRegex(query.state)}$`, "i");
  }
  if (query.titleType)
    filter.titleType = new RegExp(`^${escapeRegex(query.titleType)}$`, "i");
  if (query.primaryDamage)
    filter.primaryDamage = new RegExp(escapeRegex(query.primaryDamage), "i");
  if (query.runAndDrive) filter.runAndDrive = query.runAndDrive;
  if (query.auctionStatus === "past") {
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ auctionStatus: "ended" }, { auctionAt: { $lt: new Date() } }] },
    ];
  } else if (query.auctionStatus) {
    filter.auctionStatus = query.auctionStatus;
  }
  if (query.minBidCents !== undefined || query.maxBidCents !== undefined) {
    filter.currentBidCents = {};
    if (query.minBidCents !== undefined)
      filter.currentBidCents.$gte = Number(query.minBidCents);
    if (query.maxBidCents !== undefined)
      filter.currentBidCents.$lte = Number(query.maxBidCents);
  }
  return filter;
};

export const listPublicAuctionVehiclesService = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const sort = AUCTION_SORT_MAP[query.sort] || AUCTION_SORT_MAP.upcoming;
  const filter = buildPublicFilter(query);
  const [pageResult, total] = await Promise.all([
    runPagedQuery(
      AuctionVehicle.find(filter)
        .select(PUBLIC_VEHICLE_FIELDS)
        .sort(sort)
        .skip(skip),
      limit,
    ),
    AuctionVehicle.countDocuments(filter),
  ]);
  return {
    vehicles: pageResult.docs.map(toPublicVehicle),
    pagination: buildPagination(page, limit, total, pageResult.hasNextPage),
  };
};

// The public detail also returns the latest SENT or APPROVED quotation as
// an estimate (lines + total + max bid + validUntil)   never invented
// lines. No quotation exists → estimate is null and the UI shows
// "Request estimate".
export const getPublicAuctionVehicleService = async (slugOrId) => {
  let vehicle = null;
  if (typeof slugOrId === "string" && slugOrId.trim()) {
    vehicle = await AuctionVehicle.findOne({
      slug: slugOrId,
      publicationStatus: "published",
    })
      .select(PUBLIC_VEHICLE_FIELDS)
      .lean();
  }
  if (!vehicle && mongoose.Types.ObjectId.isValid(slugOrId)) {
    vehicle = await AuctionVehicle.findOne({
      _id: slugOrId,
      publicationStatus: "published",
    })
      .select(PUBLIC_VEHICLE_FIELDS)
      .lean();
  }
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  const estimate = await AuctionQuotation.findOne({
    vehicle: vehicle._id,
    status: { $in: ["sent", "approved"] },
  })
    .sort({ version: -1 })
    .select(
      "version lines totalCents currency maxBidCents maxBidCurrency status validUntil",
    )
    .lean();
  return { vehicle: toPublicVehicle(vehicle), estimate: estimate || null };
};

// ─── Admin: vehicle CRUD + publication ───────────────────────────────────────
export const listAdminAuctionVehiclesService = async (
  query = {},
  admin = null,
) => {
  const { page, limit, skip } = parsePagination(query);
  const sort = AUCTION_SORT_MAP[query.sort] || AUCTION_SORT_MAP.newest;
  const filter = buildPublicFilter({ ...query, auctionStatus: undefined });
  delete filter.publicationStatus;
  if (query.publicationStatus)
    filter.publicationStatus = query.publicationStatus;
  if (query.auctionStatus && query.auctionStatus !== "past")
    filter.auctionStatus = query.auctionStatus;
  if (admin?.role === "seller" || admin?.role === "manager")
    filter.createdBy = admin._id;
  const [pageResult, total] = await Promise.all([
    runPagedQuery(
      AuctionVehicle.find(filter).select("-__v -history").sort(sort).skip(skip),
      limit,
    ),
    AuctionVehicle.countDocuments(filter),
  ]);
  return {
    vehicles: pageResult.docs,
    pagination: buildPagination(page, limit, total, pageResult.hasNextPage),
  };
};

export const getAdminAuctionVehicleService = async (id, admin = null) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id).select("-__v").lean();
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  return vehicle;
};

const pushHistory = (doc, field, from, to, changedBy) => {
  doc.history = doc.history || [];
  doc.history.push({
    field,
    from: from ?? null,
    to: to ?? null,
    changedBy,
    changedAt: new Date(),
  });
  if (doc.history.length > 50) doc.history = doc.history.slice(-50);
};

export const createAuctionVehicleService = async (
  data = {},
  files = [],
  admin,
) => {
  const images = await uploadAuctionImages(files);
  try {
    const vehicle = await AuctionVehicle.create({
      ...data,
      images,
      createdBy: admin?._id,
    });
    return vehicle.toObject();
  } catch (error) {
    await deleteAuctionImagesBestEffort(images);
    throw error;
  }
};

const EDITABLE_VEHICLE_FIELDS = [
  "make",
  "model",
  "year",
  "trim",
  "vin",
  "lotNumber",
  "provider",
  "sourceUrl",
  "location",
  "auctionAt",
  "auctionTimezone",
  "auctionStatus",
  "currentBidCents",
  "currentBidCurrency",
  "reserveCents",
  "reserveCurrency",
  "mileage",
  "mileageUnit",
  "odometerStatus",
  "engine",
  "transmission",
  "fuel",
  "drivetrain",
  "bodyStyle",
  "exteriorColor",
  "titleType",
  "primaryDamage",
  "secondaryDamage",
  "runAndDrive",
  "keys",
  "description",
  "conditionNotes",
  "adminNotes",
  "lastVerifiedAt",
];

export const updateAuctionVehicleService = async (
  id,
  data = {},
  admin = null,
) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id);
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  for (const key of EDITABLE_VEHICLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
    const value = data[key];
    if (value === "" || value === null) {
      if (
        [
          "trim",
          "vin",
          "lotNumber",
          "sourceUrl",
          "odometerStatus",
          "engine",
          "transmission",
          "fuel",
          "drivetrain",
          "bodyStyle",
          "exteriorColor",
          "titleType",
          "primaryDamage",
          "secondaryDamage",
          "description",
          "conditionNotes",
          "adminNotes",
        ].includes(key)
      ) {
        vehicle.set(key, undefined);
      } else if (key === "auctionAt" || key === "lastVerifiedAt") {
        vehicle.set(key, null);
      } else if (
        key === "currentBidCents" ||
        key === "reserveCents" ||
        key === "mileage"
      ) {
        vehicle.set(key, null);
      }
      continue;
    }
    if (key === "auctionStatus" && value !== vehicle.auctionStatus) {
      pushHistory(
        vehicle,
        "auctionStatus",
        vehicle.auctionStatus,
        value,
        admin?._id,
      );
    }
    vehicle.set(key, value);
  }
  await vehicle.save();
  const updated = vehicle.toObject();
  delete updated.__v;
  return updated;
};

export const setAuctionPublicationService = async (
  id,
  publicationStatus,
  admin = null,
) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id);
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  if (
    !isPublicationTransitionAllowed(
      vehicle.publicationStatus,
      publicationStatus,
    )
  ) {
    throw new ApiError(
      409,
      `Cannot move an auction vehicle from ${vehicle.publicationStatus} to ${publicationStatus}`,
    );
  }
  pushHistory(
    vehicle,
    "publicationStatus",
    vehicle.publicationStatus,
    publicationStatus,
    admin?._id,
  );
  vehicle.publicationStatus = publicationStatus;
  await vehicle.save();
  return vehicle.toObject();
};

export const deleteAuctionVehicleService = async (id, admin = null) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id);
  if (!vehicle) return { deleted: false };
  const requestCount = await AuctionRequest.countDocuments({ vehicle: id });
  if (requestCount > 0) {
    throw new ApiError(
      409,
      "This vehicle has customer requests and cannot be deleted. Archive it instead to keep the request history.",
    );
  }
  await deleteAuctionImagesBestEffort(vehicle.images);
  await AuctionVehicle.findByIdAndDelete(id);
  return { deleted: true };
};

// ─── Admin: vehicle images ───────────────────────────────────────────────────
export const addAuctionImagesService = async (
  id,
  newImages = [],
  admin = null,
) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id).select("images");
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  if (vehicle.images.length + newImages.length > MAX_AUCTION_IMAGES) {
    throw new ApiError(
      400,
      `An auction vehicle can have at most ${MAX_AUCTION_IMAGES} images`,
    );
  }
  const updated = await AuctionVehicle.findOneAndUpdate(
    {
      _id: id,
      $expr: {
        $lte: [
          { $size: { $ifNull: ["$images", []] } },
          MAX_AUCTION_IMAGES - newImages.length,
        ],
      },
    },
    { $push: { images: { $each: newImages } } },
    { new: true, runValidators: true, select: "images" },
  ).lean();
  if (!updated)
    throw new ApiError(
      409,
      "Listing changed while adding images. Please try again.",
    );
  return updated;
};

export const replaceAuctionImagesService = async (
  id,
  newImages = [],
  admin = null,
) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id).select("images");
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  if (!newImages.length || newImages.length > MAX_AUCTION_IMAGES) {
    throw new ApiError(
      400,
      `Provide between 1 and ${MAX_AUCTION_IMAGES} images`,
    );
  }
  const oldImages = vehicle.images;
  const updated = await AuctionVehicle.findByIdAndUpdate(
    id,
    { $set: { images: newImages } },
    { new: true, runValidators: true, select: "images" },
  ).lean();
  await deleteAuctionImagesBestEffort(oldImages);
  return updated;
};

export const removeAuctionImageService = async (id, publicId, admin = null) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id).select("images");
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  const target = vehicle.images.find((img) => img.public_id === publicId);
  if (!target) return vehicle.toObject();
  await deleteAuctionImagesBestEffort([target]);
  const updated = await AuctionVehicle.findByIdAndUpdate(
    id,
    { $pull: { images: { public_id: publicId } } },
    { new: true, select: "images" },
  ).lean();
  return updated;
};

export const reorderAuctionImagesService = async (
  id,
  orderedPublicIds = [],
  admin = null,
) => {
  validateObjectId(id, "auction vehicle ID");
  await assertManagerOwnsAuctionVehicle(admin, id);
  const vehicle = await AuctionVehicle.findById(id).select("images");
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  const currentIds = vehicle.images.map((img) => img.public_id);
  const sameSet =
    currentIds.length === orderedPublicIds.length &&
    currentIds.every((pid) => orderedPublicIds.includes(pid));
  if (!sameSet) {
    throw new ApiError(
      400,
      "Reorder list must contain exactly the vehicle's existing images",
    );
  }
  const byId = new Map(vehicle.images.map((img) => [img.public_id, img]));
  const reordered = orderedPublicIds.map((pid) => byId.get(pid));
  return AuctionVehicle.findByIdAndUpdate(
    id,
    { $set: { images: reordered } },
    { new: true, select: "images" },
  ).lean();
};

// ─── Guest: create request ───────────────────────────────────────────────────
// Requestable only when the vehicle is published and its auction has not
// been cancelled. Duplicate protection: (a) a client Idempotency-Key, (b)
// the body hash, (c) same phone + vehicle within 24h   any hit returns the
// existing request with replay:true instead of creating a second one.
export const createAuctionRequestService = async (
  vehicleId,
  body = {},
  idempotencyKey = null,
) => {
  validateObjectId(vehicleId, "auction vehicle ID");
  const vehicle = await AuctionVehicle.findById(vehicleId)
    .select("publicationStatus auctionStatus")
    .lean();
  if (!vehicle) throw new ApiError(404, "Auction vehicle not found");
  if (vehicle.publicationStatus !== "published") {
    throw new ApiError(409, "This vehicle is not accepting requests right now");
  }
  if (vehicle.auctionStatus === "cancelled") {
    throw new ApiError(
      409,
      "This auction was cancelled, so requests are closed",
    );
  }
  const requestHash = hashAuctionRequest({
    ...body,
    vehicle: String(vehicleId),
  });
  if (idempotencyKey) {
    const existing = await AuctionRequest.findOne({ idempotencyKey }).lean();
    if (existing) return { request: existing, replay: true };
  }
  const byHash = await AuctionRequest.findOne({
    requestHash,
    vehicle: vehicleId,
  }).lean();
  if (byHash) return { request: byHash, replay: true };
  const since = new Date(Date.now() - REQUEST_DEDUPE_WINDOW_MS);
  const recent = await AuctionRequest.findOne({
    vehicle: vehicleId,
    phone: body.phone,
    createdAt: { $gte: since },
  }).lean();
  if (recent) return { request: recent, replay: true };
  const request = await AuctionRequest.create({
    vehicle: vehicleId,
    ...body,
    idempotencyKey: idempotencyKey || undefined,
    requestHash,
    history: [{ status: "submitted", by: null, at: new Date(), note: null }],
  });
  return { request: request.toObject(), replay: false };
};

// ─── Admin: requests ─────────────────────────────────────────────────────────
export const listAuctionRequestsService = async (query = {}, admin = null) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};
  const ownFilter = await requestVehicleFilter(admin);
  if (ownFilter) Object.assign(filter, ownFilter);
  if (query.requestStatus) filter.status = query.requestStatus;
  if (query.vehicle) {
    validateObjectId(query.vehicle, "vehicle ID");
    filter.vehicle = query.vehicle;
  }
  if (query.keyword) {
    const regex = new RegExp(escapeRegex(query.keyword.trim()), "i");
    filter.$or = [{ customerName: regex }, { phone: regex }, { email: regex }];
  }
  const [pageResult, total] = await Promise.all([
    runPagedQuery(
      AuctionRequest.find(filter)
        .populate({
          path: "vehicle",
          select:
            "slug make model year lotNumber provider auctionStatus publicationStatus images.url",
        })
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip),
      limit,
    ),
    AuctionRequest.countDocuments(filter),
  ]);
  return {
    requests: pageResult.docs,
    pagination: buildPagination(page, limit, total, pageResult.hasNextPage),
  };
};

export const getAuctionRequestService = async (id, admin = null) => {
  validateObjectId(id, "request ID");
  const request = await AuctionRequest.findById(id)
    .populate({
      path: "vehicle",
      select:
        "slug make model year lotNumber provider auctionStatus publicationStatus images.url currentBidCents currentBidCurrency",
    })
    .lean();
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  return request;
};

export const updateAuctionRequestStatusService = async (
  id,
  status,
  note,
  admin = null,
) => {
  validateObjectId(id, "request ID");
  const request = await AuctionRequest.findById(id);
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  if (!isRequestTransitionAllowed(request.status, status)) {
    throw new ApiError(
      409,
      `Cannot move a request from ${request.status} to ${status}`,
    );
  }
  // Atomic guarded transition: a concurrent status change wins the race
  // and this update reports 409 instead of silently overwriting it.
  const updated = await AuctionRequest.findOneAndUpdate(
    { _id: id, status: request.status },
    {
      $set: { status },
      $push: {
        history: {
          status,
          by: admin?._id || null,
          at: new Date(),
          note: note || null,
        },
        ...(note
          ? { internalNotes: { note, by: admin?._id || null, at: new Date() } }
          : {}),
      },
    },
    { new: true },
  ).lean();
  if (!updated)
    throw new ApiError(
      409,
      "Request changed while updating. Please try again.",
    );
  return updated;
};

// ─── Admin: quotations ───────────────────────────────────────────────────────
export const createQuotationService = async (
  requestId,
  body = {},
  admin = null,
) => {
  validateObjectId(requestId, "request ID");
  const request = await AuctionRequest.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  if (["rejected", "cancelled", "expired", "closed"].includes(request.status)) {
    throw new ApiError(
      409,
      `Cannot create a quotation for a ${request.status} request`,
    );
  }
  // Fee check happens BEFORE any write: a safar_service_fee line must
  // equal the configured fee exactly (see auctionMoney.js).
  let fee;
  try {
    fee = validateSafarFeeLines(body.lines);
  } catch (error) {
    throw new ApiError(400, error.message);
  }
  const totalCents = sumLineCents(body.lines);
  const latest = await AuctionQuotation.findOne({ request: requestId })
    .sort({ version: -1 })
    .select("version")
    .lean();
  const version = (latest?.version || 0) + 1;
  // Supersede previous draft/sent quotations only   an APPROVED quotation
  // is never auto-superseded; it stays the basis for bids until a new
  // quotation is itself approved by the customer.
  const previous = await AuctionQuotation.find({
    request: requestId,
    status: { $in: ["draft", "sent"] },
  }).select("_id");
  const quotation = await AuctionQuotation.create({
    request: requestId,
    vehicle: request.vehicle,
    version,
    lines: body.lines,
    totalCents,
    currency: body.currency || "USD",
    maxBidCents: body.maxBidCents,
    maxBidCurrency: body.maxBidCurrency || "USD",
    status: "draft",
    validUntil: body.validUntil || null,
    termsVersion: body.termsVersion || null,
    safarFeeCents: body.lines.some((l) => l.category === "safar_service_fee")
      ? fee.amountCents
      : null,
    createdBy: admin?._id,
    supersedes: previous.length ? previous[previous.length - 1]._id : null,
  });
  if (previous.length) {
    await AuctionQuotation.updateMany(
      { _id: { $in: previous.map((q) => q._id) } },
      { $set: { status: "superseded" } },
    );
  }
  if (
    ![
      "quotation_in_preparation",
      "quotation_sent",
      "awaiting_customer_approval",
    ].includes(request.status)
  ) {
    await AuctionRequest.findByIdAndUpdate(requestId, {
      $set: { status: "quotation_in_preparation" },
      $push: {
        history: {
          status: "quotation_in_preparation",
          by: admin?._id || null,
          at: new Date(),
          note: null,
        },
      },
    });
  }
  return quotation.toObject();
};

export const listQuotationsService = async (requestId, admin = null) => {
  validateObjectId(requestId, "request ID");
  const request = await AuctionRequest.findById(requestId)
    .select("vehicle")
    .lean();
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  return AuctionQuotation.find({ request: requestId })
    .sort({ version: -1 })
    .lean();
};

export const sendQuotationService = async (quotationId, admin = null) => {
  validateObjectId(quotationId, "quotation ID");
  const quotation = await AuctionQuotation.findById(quotationId);
  if (!quotation) throw new ApiError(404, "Quotation not found");
  const request = await AuctionRequest.findById(quotation.request)
    .select("vehicle")
    .lean();
  await assertManagerOwnsAuctionRequest(admin, request);
  if (quotation.status !== "draft") {
    throw new ApiError(
      409,
      `Only a draft quotation can be sent (current: ${quotation.status})`,
    );
  }
  quotation.status = "sent";
  quotation.sentAt = new Date();
  await quotation.save();
  await AuctionVehicle.findByIdAndUpdate(quotation.vehicle, {
    $set: { currentQuotationId: quotation._id },
  });
  await AuctionRequest.findByIdAndUpdate(quotation.request, {
    $set: { status: "quotation_sent" },
    $push: {
      history: {
        status: "quotation_sent",
        by: admin?._id || null,
        at: new Date(),
        note: null,
      },
    },
  });
  return quotation.toObject();
};

// Approving records the CUSTOMER's decision (reported by the admin
// there is no customer login in this phase). Only a sent quotation whose
// validUntil has not passed can be approved.
export const approveQuotationService = async (
  quotationId,
  byCustomerName,
  admin = null,
) => {
  validateObjectId(quotationId, "quotation ID");
  const quotation = await AuctionQuotation.findById(quotationId);
  if (!quotation) throw new ApiError(404, "Quotation not found");
  const request = await AuctionRequest.findById(quotation.request)
    .select("vehicle")
    .lean();
  await assertManagerOwnsAuctionRequest(admin, request);
  if (quotation.status !== "sent") {
    throw new ApiError(
      409,
      `Only a sent quotation can be approved (current: ${quotation.status})`,
    );
  }
  if (
    quotation.validUntil &&
    new Date(quotation.validUntil).getTime() < Date.now()
  ) {
    throw new ApiError(409, "This quotation has expired");
  }
  quotation.status = "approved";
  quotation.decision = { decision: "approved", at: new Date(), byCustomerName };
  await quotation.save();
  await AuctionRequest.findByIdAndUpdate(quotation.request, {
    $set: { status: "approved_by_customer" },
    $push: {
      history: {
        status: "approved_by_customer",
        by: admin?._id || null,
        at: new Date(),
        note: null,
      },
    },
  });
  return quotation.toObject();
};

export const rejectQuotationService = async (
  quotationId,
  byCustomerName,
  admin = null,
) => {
  validateObjectId(quotationId, "quotation ID");
  const quotation = await AuctionQuotation.findById(quotationId);
  if (!quotation) throw new ApiError(404, "Quotation not found");
  const request = await AuctionRequest.findById(quotation.request)
    .select("vehicle")
    .lean();
  await assertManagerOwnsAuctionRequest(admin, request);
  if (quotation.status !== "sent") {
    throw new ApiError(
      409,
      `Only a sent quotation can be rejected (current: ${quotation.status})`,
    );
  }
  quotation.status = "rejected";
  quotation.decision = { decision: "rejected", at: new Date(), byCustomerName };
  await quotation.save();
  await AuctionRequest.findByIdAndUpdate(quotation.request, {
    $set: { status: "quotation_in_preparation" },
    $push: {
      history: {
        status: "quotation_in_preparation",
        by: admin?._id || null,
        at: new Date(),
        note: "Quotation rejected by customer",
      },
    },
  });
  return quotation.toObject();
};

// ─── Admin: bids ─────────────────────────────────────────────────────────────
export const createBidRecordService = async (
  requestId,
  body = {},
  admin = null,
) => {
  validateObjectId(requestId, "request ID");
  const request = await AuctionRequest.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  validateObjectId(body.quotationId, "quotation ID");
  const quotation = await AuctionQuotation.findById(body.quotationId).lean();
  if (!quotation || String(quotation.request) !== String(requestId)) {
    throw new ApiError(404, "Quotation not found for this request");
  }
  const check = canPlaceBid({
    quotationStatus: quotation.status,
    validUntil: quotation.validUntil,
    bidCents: body.bidCents,
    approvedMaxBidCents: quotation.maxBidCents,
  });
  if (!check.ok) {
    const messages = {
      quotation_not_approved:
        "Bids can only be recorded against an approved quotation",
      quotation_expired: "The approved quotation has expired",
      invalid_bid_amount: "Bid amount is invalid",
      bid_exceeds_approved_max: "Bid exceeds the customer-approved maximum bid",
    };
    throw new ApiError(409, messages[check.reason] || "Bid cannot be recorded");
  }
  const bid = await AuctionBidRecord.create({
    request: requestId,
    vehicle: request.vehicle,
    quotation: quotation._id,
    quotationVersion: quotation.version,
    approvedMaxBidCents: quotation.maxBidCents,
    bidCents: body.bidCents,
    bidCurrency: body.bidCurrency || "USD",
    bidAt: body.bidAt || new Date(),
    operator: admin?._id || null,
    result: body.result || "pending",
    evidenceRef: body.evidenceRef || undefined,
    notes: body.notes || undefined,
  });
  return bid.toObject();
};

export const listBidRecordsService = async (requestId, admin = null) => {
  validateObjectId(requestId, "request ID");
  const request = await AuctionRequest.findById(requestId)
    .select("vehicle")
    .lean();
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  return AuctionBidRecord.find({ request: requestId })
    .sort({ bidAt: -1 })
    .lean();
};

// ─── Admin: shipments ────────────────────────────────────────────────────────
export const createShipmentService = async (
  requestId,
  body = {},
  admin = null,
) => {
  validateObjectId(requestId, "request ID");
  const request = await AuctionRequest.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  const existing = await AuctionShipment.findOne({ request: requestId }).lean();
  if (existing)
    throw new ApiError(409, "A shipment already exists for this request");
  const wonBid = await AuctionBidRecord.findOne({
    request: requestId,
    result: "won",
  })
    .sort({ bidAt: -1 })
    .lean();
  if (!wonBid) {
    throw new ApiError(
      409,
      "A shipment can only be created after a bid is won",
    );
  }
  let bidRecord = wonBid;
  if (body.bidRecordId) {
    validateObjectId(body.bidRecordId, "bid record ID");
    const named = await AuctionBidRecord.findOne({
      _id: body.bidRecordId,
      request: requestId,
    }).lean();
    if (!named || named.result !== "won") {
      throw new ApiError(
        409,
        "The named bid record is not a won bid for this request",
      );
    }
    bidRecord = named;
  }
  const shipment = await AuctionShipment.create({
    request: requestId,
    vehicle: request.vehicle,
    bidRecord: bidRecord._id,
    shippingMethod: body.shippingMethod || undefined,
    shipmentRef: body.shipmentRef || undefined,
    vessel: body.vessel || undefined,
    container: body.container || undefined,
    tracking: body.tracking || undefined,
    estimatedDeparture: body.estimatedDeparture || null,
    estimatedArrival: body.estimatedArrival || null,
  });
  return shipment.toObject();
};

const SHIPMENT_EDITABLE_FIELDS = [
  "purchaseStatus",
  "pickupStatus",
  "exportStatus",
  "shippingMethod",
  "shipmentRef",
  "vessel",
  "container",
  "tracking",
  "estimatedDeparture",
  "actualDeparture",
  "estimatedArrival",
  "actualArrival",
  "customsStatus",
  "deliveryStatus",
];

export const updateShipmentService = async (id, body = {}, admin = null) => {
  validateObjectId(id, "shipment ID");
  const shipment = await AuctionShipment.findById(id);
  if (!shipment) throw new ApiError(404, "Shipment not found");
  const request = await AuctionRequest.findById(shipment.request)
    .select("vehicle")
    .lean();
  await assertManagerOwnsAuctionRequest(admin, request);
  for (const key of SHIPMENT_EDITABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, key))
      shipment.set(key, body[key]);
  }
  if (Array.isArray(body.confirmedLines)) {
    // Confirmed charges replace the whole list (admin re-enters the full
    // confirmed set); they are never merged into quotation estimates.
    for (const line of body.confirmedLines) {
      if (!Number.isInteger(line.amountCents) || line.amountCents < 0) {
        throw new ApiError(
          400,
          "Confirmed line amounts must be non-negative integer cents",
        );
      }
    }
    shipment.confirmedLines = body.confirmedLines;
  }
  if (body.customerUpdate) {
    shipment.customerUpdates.push({
      message: body.customerUpdate,
      at: new Date(),
      by: admin?._id || null,
    });
  }
  if (body.internalNote) {
    shipment.internalNotes.push({
      note: body.internalNote,
      by: admin?._id || null,
      at: new Date(),
    });
  }
  await shipment.save();
  return shipment.toObject();
};

export const getShipmentByRequestService = async (requestId, admin = null) => {
  validateObjectId(requestId, "request ID");
  const request = await AuctionRequest.findById(requestId)
    .select("vehicle")
    .lean();
  if (!request) throw new ApiError(404, "Request not found");
  await assertManagerOwnsAuctionRequest(admin, request);
  return AuctionShipment.findOne({ request: requestId }).lean();
};

export { getSafarServiceFee };
