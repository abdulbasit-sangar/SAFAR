import { Router } from "express";
import {
  createCar,
  getAllCars,
  getAdminCars,
  getAdminCarById,
  updateCar,
  getCarById,
  searchCars,
  filterCars,
  getSimilarCars,
  toggleFeatureCar,
  toggleHideCar,
  toggleSoldCar,
  updateCarFeatures,
  addCarImages,
  removeCarImage,
  replaceCarImages,
  reorderCarImages,
  getFeaturedCars,
  deleteCar,
  getCarOptions,
  getCreationStatus,
  getExpenseConfig,
  updateExpenseConfig,
  reviewCar,
} from "../controllers/car.controller.js";
import { verifyJWT, requireRole } from "../middlewares/auth.middleware.js";
import {
  uploadMultiple,
  handleUploadErrors,
  rejectOversizedRequests,
} from "../middlewares/upload.middleware.js";
import { validateImageBuffers } from "../middlewares/imageValidation.middleware.js";
import {
  validateCreateCar,
  validateMinImagesToPublish,
  validateUpdateFeatures,
  validateUpdateCar,
  validateRemoveImage,
  parseFeaturesField,
} from "../validators/car.validator.js";
import {
  uploadLimiter,
  searchLimiter,
} from "../middlewares/rateLimiter.middleware.js";
import { normalizeVinField } from "../utils/vin.js";

const router = Router();

// Public   named routes (order matters, before /:id)
router.get("/featured", getFeaturedCars);
router.get("/options", getCarOptions);
router.get("/search", searchLimiter, searchCars);
router.get("/filter", searchLimiter, filterCars);
router.get("/", getAllCars);
router.get("/similar/:id", getSimilarCars);

router.get(
  "/admin",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  getAdminCars,
);
// Expense-config routes MUST be registered before /admin/:id   otherwise
// "expense-config" would be read as a car ID.
router.get(
  "/admin/expense-config",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  getExpenseConfig,
);
router.put(
  "/admin/expense-config",
  verifyJWT,
  requireRole("superadmin"),
  updateExpenseConfig,
);
router.get(
  "/admin/:id",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  getAdminCarById,
);
router.get(
  "/creation-status/:key",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  getCreationStatus,
);
router.get("/:id", getCarById);

// Create   SECURITY FIX: validateImageBuffers added after multer,
// so MIME spoofing is rejected before any ImageKit upload.
router.post(
  "/",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  uploadLimiter,
  rejectOversizedRequests,
  uploadMultiple,
  handleUploadErrors,
  validateImageBuffers,
  parseFeaturesField,
  normalizeVinField,
  validateCreateCar,
  validateMinImagesToPublish,
  createCar,
);

router.patch("/review/:id", verifyJWT, requireRole("superadmin"), reviewCar);
router.patch(
  "/feature/:id",
  verifyJWT,
  requireRole("superadmin"),
  toggleFeatureCar,
);
router.patch("/hide/:id", verifyJWT, requireRole("superadmin"), toggleHideCar);
router.patch(
  "/sold/:id",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  toggleSoldCar,
);
router.patch(
  "/features/:id",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  validateUpdateFeatures,
  updateCarFeatures,
);

router.patch(
  "/images/:id",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  uploadLimiter,
  rejectOversizedRequests,
  uploadMultiple,
  handleUploadErrors,
  validateImageBuffers,
  addCarImages,
);
router.put(
  "/images/:id",
  verifyJWT,
  requireRole("superadmin"),
  uploadLimiter,
  rejectOversizedRequests,
  uploadMultiple,
  handleUploadErrors,
  validateImageBuffers,
  replaceCarImages,
);
router.delete(
  "/images/:id",
  verifyJWT,
  requireRole("superadmin"),
  validateRemoveImage,
  removeCarImage,
);
router.patch(
  "/:id",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  normalizeVinField,
  validateUpdateCar,
  updateCar,
);

// DELETE was verified in the audit to already carry auth + role
// it is kept exactly as in the original, not a new fix.
router.delete(
  "/:id",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  deleteCar,
);
router.patch(
  "/images/:id/reorder",
  verifyJWT,
  requireRole("superadmin", "seller", "manager"),
  reorderCarImages,
);

export default router;
