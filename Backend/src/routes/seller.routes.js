import { Router } from "express";
import {
  registerSeller,
  verifySellerEmail,
  resendSellerEmailCode,
  loginSeller,
  refreshSellerToken,
  logoutSeller,
  getSellerMe,
  googleStatus,
  googleStart,
  googleCallback,
  googleExchange,
  updateSellerProfile,
  submitSellerVerification,
  setSellerPassword,
  getNotifications,
  markNotificationsRead,
  forgotSellerPassword,
  resendSellerOtp,
  verifySellerResetOtp,
  resetSellerPassword,
  getAllSellers,
  getSellerById,
  approveSeller,
  rejectSeller,
  requestSellerInfo,
  activateSeller,
  deactivateSeller,
  deleteSeller,
  downloadSellerDocument,
  getActivityLog,
} from "../controllers/seller.controller.js";
import { verifyJWT, requireRole } from "../middlewares/auth.middleware.js";
import { uploadSellerDocuments } from "../middlewares/documentUpload.middleware.js";
import {
  validateRegisterSeller,
  validateEmailCode,
  validateResendEmailCode,
  validateSellerProfile,
  validateVerificationDecision,
  validateSetPassword,
} from "../validators/seller.validator.js";
import {
  validateLogin,
  validateForgotPassword,
  validateVerifyOtp,
  validateResetPassword,
} from "../validators/auth.validator.js";
import {
  authLimiter,
  managerRegisterLimiter,
  otpRequestLimiter,
  otpResendLimiter,
  otpVerifyLimiter,
  resetPasswordLimiter,
  refreshLimiter,
} from "../middlewares/rateLimiter.middleware.js";

const router = Router();
const sellerOnly = [verifyJWT, requireRole("seller")];
const superadminOnly = [verifyJWT, requireRole("superadmin")];

// Public seller auth   registration needs no admin approval, but the
// emailed code must be confirmed before a dashboard session is issued.
router.post(
  "/register",
  managerRegisterLimiter,
  validateRegisterSeller,
  registerSeller,
);
router.post(
  "/verify-email",
  otpVerifyLimiter,
  validateEmailCode,
  verifySellerEmail,
);
router.post(
  "/resend-email-code",
  otpResendLimiter,
  validateResendEmailCode,
  resendSellerEmailCode,
);
router.post("/login", authLimiter, validateLogin, loginSeller);
router.get("/google/status", googleStatus);
router.get("/google/start", authLimiter, googleStart);
router.get("/google/callback", authLimiter, googleCallback);
router.post("/google/exchange", authLimiter, googleExchange);

router.post(
  "/forgot-password",
  otpRequestLimiter,
  validateForgotPassword,
  forgotSellerPassword,
);
router.post(
  "/resend-otp",
  otpResendLimiter,
  validateForgotPassword,
  resendSellerOtp,
);
router.post(
  "/verify-reset-otp",
  otpVerifyLimiter,
  validateVerifyOtp,
  verifySellerResetOtp,
);
router.post(
  "/reset-password",
  resetPasswordLimiter,
  validateResetPassword,
  resetSellerPassword,
);

// Seller session + self-service.
router.post("/refresh", refreshLimiter, refreshSellerToken);
router.post("/logout", ...sellerOnly, logoutSeller);
router.get("/me", ...sellerOnly, getSellerMe);
router.patch(
  "/profile",
  ...sellerOnly,
  validateSellerProfile,
  updateSellerProfile,
);
router.post(
  "/verification",
  ...sellerOnly,
  uploadSellerDocuments,
  submitSellerVerification,
);
router.post(
  "/set-password",
  ...sellerOnly,
  validateSetPassword,
  setSellerPassword,
);
router.get("/notifications", ...sellerOnly, getNotifications);
router.patch("/notifications/read", ...sellerOnly, markNotificationsRead);

// Admin Seller Management (superadmin only). Registered before /:id.
router.get("/", ...superadminOnly, getAllSellers);
router.get("/activity-log", ...superadminOnly, getActivityLog);
router.get("/:id", ...superadminOnly, getSellerById);
router.patch(
  "/:id/approve",
  ...superadminOnly,
  validateVerificationDecision,
  approveSeller,
);
router.patch(
  "/:id/reject",
  ...superadminOnly,
  validateVerificationDecision,
  rejectSeller,
);
router.patch(
  "/:id/request-info",
  ...superadminOnly,
  validateVerificationDecision,
  requestSellerInfo,
);
router.patch("/:id/activate", ...superadminOnly, activateSeller);
router.patch("/:id/deactivate", ...superadminOnly, deactivateSeller);
router.delete("/:id", ...superadminOnly, deleteSeller);
router.get(
  "/:id/documents/:documentId",
  ...superadminOnly,
  downloadSellerDocument,
);

export default router;
