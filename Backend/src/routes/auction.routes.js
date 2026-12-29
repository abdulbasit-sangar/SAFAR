import { Router } from "express";
import {
  listAuctionVehicles,
  getAuctionVehicle,
  createAuctionRequest,
  listAdminAuctionVehicles,
  getAdminAuctionVehicle,
  createAuctionVehicle,
  updateAuctionVehicle,
  setAuctionPublication,
  deleteAuctionVehicle,
  addAuctionImages,
  replaceAuctionImages,
  removeAuctionImage,
  reorderAuctionImages,
  listAuctionRequests,
  getAuctionRequest,
  updateAuctionRequestStatus,
  createQuotation,
  listQuotations,
  sendQuotation,
  approveQuotation,
  rejectQuotation,
  createBidRecord,
  listBidRecords,
  createShipment,
  updateShipment,
  getShipmentByRequest,
} from "../controllers/auction.controller.js";
import { verifyJWT, requireRole } from "../middlewares/auth.middleware.js";
import {
  uploadMultiple,
  handleUploadErrors,
  rejectOversizedRequests,
} from "../middlewares/upload.middleware.js";
import { validateImageBuffers } from "../middlewares/imageValidation.middleware.js";
import {
  validateAuctionQuery,
  validateCreateAuctionVehicle,
  validateUpdateAuctionVehicle,
  validatePublication,
  validateAuctionRequestCreate,
  validateAuctionRequestStatus,
  validateQuotationCreate,
  validateQuotationDecision,
  validateBidCreate,
  validateShipmentCreate,
  validateShipmentUpdate,
  validateImageReorder,
  validateAuctionRemoveImage,
  parseAuctionJsonFields,
} from "../validators/auction.validator.js";
import {
  uploadLimiter,
  searchLimiter,
  auctionRequestLimiter,
} from "../middlewares/rateLimiter.middleware.js";
import { normalizeVinField } from "../utils/vin.js";

const router = Router();
const admin = [verifyJWT, requireRole("superadmin", "seller", "manager")];
const superadmin = [verifyJWT, requireRole("superadmin")];

// ─── Public ──────────────────────────────────────────────────────────────────
// GET /   published vehicles only (searchLimiter, like the car catalog).
router.get("/", searchLimiter, validateAuctionQuery, listAuctionVehicles);
// POST /:id/requests   guest endpoint, no account. CSRF-exempt exactly like
// anonymous favorites (see csrf.middleware.js) and rate-limited per IP.
router.post(
  "/:id/requests",
  auctionRequestLimiter,
  validateAuctionRequestCreate,
  createAuctionRequest,
);

// ─── Admin (declared BEFORE /:slugOrId so "admin" is never read as a slug) ──
router.get("/admin", ...admin, validateAuctionQuery, listAdminAuctionVehicles);
router.get(
  "/admin/requests",
  ...admin,
  validateAuctionQuery,
  listAuctionRequests,
);
router.get("/admin/requests/:id", ...admin, getAuctionRequest);
router.patch(
  "/admin/requests/:id/status",
  ...admin,
  validateAuctionRequestStatus,
  updateAuctionRequestStatus,
);
router.get("/admin/requests/:id/quotations", ...admin, listQuotations);
router.post(
  "/admin/requests/:id/quotations",
  ...admin,
  validateQuotationCreate,
  createQuotation,
);
router.get("/admin/requests/:id/bids", ...admin, listBidRecords);
router.post(
  "/admin/requests/:id/bids",
  ...admin,
  validateBidCreate,
  createBidRecord,
);
router.get("/admin/requests/:id/shipments", ...admin, getShipmentByRequest);
router.post(
  "/admin/requests/:id/shipments",
  ...admin,
  validateShipmentCreate,
  createShipment,
);
router.patch("/admin/quotations/:id/send", ...admin, sendQuotation);
router.patch(
  "/admin/quotations/:id/approve",
  ...admin,
  validateQuotationDecision,
  approveQuotation,
);
router.patch(
  "/admin/quotations/:id/reject",
  ...admin,
  validateQuotationDecision,
  rejectQuotation,
);
router.patch(
  "/admin/shipments/:id",
  ...admin,
  validateShipmentUpdate,
  updateShipment,
);

router.get("/admin/:id", ...admin, getAdminAuctionVehicle);
router.post(
  "/",
  ...admin,
  uploadLimiter,
  rejectOversizedRequests,
  uploadMultiple,
  handleUploadErrors,
  validateImageBuffers,
  parseAuctionJsonFields,
  normalizeVinField,
  validateCreateAuctionVehicle,
  createAuctionVehicle,
);
router.patch(
  "/:id",
  ...admin,
  normalizeVinField,
  validateUpdateAuctionVehicle,
  updateAuctionVehicle,
);
router.post(
  "/admin/:id/publish",
  ...admin,
  (req, res, next) => {
    req.body = { publicationStatus: "published" };
    next();
  },
  validatePublication,
  setAuctionPublication,
);
router.post(
  "/admin/:id/hide",
  ...admin,
  (req, res, next) => {
    req.body = { publicationStatus: "hidden" };
    next();
  },
  validatePublication,
  setAuctionPublication,
);
router.post(
  "/admin/:id/archive",
  ...admin,
  (req, res, next) => {
    req.body = { publicationStatus: "archived" };
    next();
  },
  validatePublication,
  setAuctionPublication,
);
router.patch(
  "/admin/:id/images",
  ...admin,
  uploadLimiter,
  rejectOversizedRequests,
  uploadMultiple,
  handleUploadErrors,
  validateImageBuffers,
  addAuctionImages,
);
router.put(
  "/admin/:id/images",
  ...superadmin,
  uploadLimiter,
  rejectOversizedRequests,
  uploadMultiple,
  handleUploadErrors,
  validateImageBuffers,
  replaceAuctionImages,
);
router.delete(
  "/admin/:id/images",
  ...superadmin,
  validateAuctionRemoveImage,
  removeAuctionImage,
);
router.patch(
  "/admin/:id/images/reorder",
  ...admin,
  validateImageReorder,
  reorderAuctionImages,
);
router.delete("/:id", ...superadmin, deleteAuctionVehicle);

// GET /:slugOrId   slug first, then ObjectId (service handles both).
router.get("/:slugOrId", getAuctionVehicle);

export default router;
