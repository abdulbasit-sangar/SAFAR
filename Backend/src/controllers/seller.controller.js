import { asyncHandler, ApiResponse, ApiError } from "../utils/apiHelpers.js";
import {
  cookieOptionsFor,
  refreshCookieNameForRole,
} from "../utils/tokenUtils.js";
import { isSecureCookieContext } from "../utils/cookieSecurity.js";
import {
  loginAdminService,
  logoutAdminService,
  refreshAccessTokenService,
  forgotPasswordService,
  resendOtpService,
  verifyResetOtpService,
  resetPasswordService,
} from "../services/auth.service.js";
import {
  registerSellerService,
  verifySellerEmailService,
  authenticateGoogleSeller,
  createGoogleHandoff,
  exchangeGoogleHandoffService,
  updateSellerProfileService,
  submitVerificationService,
  listSellersService,
  getSellerByIdService,
  decideSellerVerificationService,
  setSellerActiveStatusService,
  deleteSellerService,
  getSellerDocumentService,
  listNotificationsService,
  markNotificationsReadService,
  listActivityLogService,
} from "../services/seller.service.js";
import {
  isGoogleAuthConfigured,
  buildGoogleAuthUrl,
  createOAuthState,
  hashOAuthState,
  oauthStateMatches,
  createCodeVerifier,
  codeChallengeFor,
  exchangeGoogleCode,
  verifyGoogleIdToken,
  createHandoffCode,
  hashHandoffCode,
  handoffCodeMatches,
  HANDOFF_TTL_MS,
} from "../services/googleAuth.service.js";
import { resendSellerEmailCodeService } from "../services/emailCode.service.js";
import Admin from "../models/admin.model.js";

const SELLER_COOKIE = () => refreshCookieNameForRole("seller");
const frontendUrl = () =>
  (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

const sendSession = (
  req,
  res,
  status,
  { admin, accessToken, refreshToken },
  message,
) =>
  res
    .status(status)
    .cookie(SELLER_COOKIE(), refreshToken, cookieOptionsFor(req))
    .json(new ApiResponse(status, { admin, accessToken }, message));

// POST /api/sellers/register   public. Creates the account and emails
// a 6-digit code; NO session until the code is confirmed.
export const registerSeller = asyncHandler(async (req, res) => {
  const result = await registerSellerService(req.body);
  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        result,
        result.codeSent
          ? "Verification code sent to your email"
          : "Seller account created. Please request a verification code.",
      ),
    );
});

// POST /api/sellers/verify-email   public. Correct code activates the
// account and opens the seller dashboard (session issued here).
export const verifySellerEmail = asyncHandler(async (req, res) => {
  const session = await verifySellerEmailService(req.body);
  return sendSession(req, res, 200, session, "Email verified successfully");
});

// POST /api/sellers/resend-email-code   public, generic response.
export const resendSellerEmailCode = asyncHandler(async (req, res) => {
  const result = await resendSellerEmailCodeService(req.body);
  return res.status(200).json(new ApiResponse(200, {}, result.message));
});

// POST /api/sellers/login   sellers (incl. legacy managers) only.
export const loginSeller = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const session = await loginAdminService({
    email,
    password,
    expectedRole: "seller",
  });
  return sendSession(req, res, 200, session, "Login successful");
});

export const refreshSellerToken = asyncHandler(async (req, res) => {
  const incoming = req.cookies?.[SELLER_COOKIE()];
  const { accessToken, refreshToken } = await refreshAccessTokenService(
    incoming,
    "seller",
  );
  return res
    .status(200)
    .cookie(SELLER_COOKIE(), refreshToken, cookieOptionsFor(req))
    .json(new ApiResponse(200, { accessToken }, "Access token refreshed"));
});

export const logoutSeller = asyncHandler(async (req, res) => {
  await logoutAdminService(req.admin._id);
  return res
    .status(200)
    .clearCookie(SELLER_COOKIE(), cookieOptionsFor(req))
    .json(new ApiResponse(200, {}, "Logged out successfully"));
});

export const getSellerMe = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, { admin: req.admin }, "Seller profile fetched"));
});

// ─── Google OAuth ──────────────────────────────────────────────────────
const STATE_COOKIE = "googleOAuthState";
const VERIFIER_COOKIE = "googleOAuthVerifier";
const stateCookieOptionsFor = (req) => ({
  httpOnly: true,
  secure: isSecureCookieContext(req),
  // Lax: the callback is a top-level GET redirect from Google, so the
  // cookie is sent; cross-site POSTs never carry it.
  sameSite: "Lax",
  maxAge: 10 * 60 * 1000,
  path: "/",
});

// GET /api/sellers/google/status   the button stays visible either
// way; enabled:false makes clicking it explain instead of redirecting.
export const googleStatus = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enabled: isGoogleAuthConfigured() },
        "Google sign-in status",
      ),
    );
});

// GET /api/sellers/google/start
export const googleStart = asyncHandler(async (req, res) => {
  if (!isGoogleAuthConfigured()) {
    // The button is always visible; land back on sign-in with a clear
    // message instead of a raw JSON error page.
    return res.redirect(
      `${frontendUrl()}/seller/login?error=google_not_configured`,
    );
  }
  const state = createOAuthState();
  const verifier = createCodeVerifier();
  res.cookie(STATE_COOKIE, hashOAuthState(state), stateCookieOptionsFor(req));
  res.cookie(VERIFIER_COOKIE, verifier, stateCookieOptionsFor(req));
  return res.redirect(buildGoogleAuthUrl(state, codeChallengeFor(verifier)));
});

// GET /api/sellers/google/callback?code&state
export const googleCallback = asyncHandler(async (req, res) => {
  const fail = (code) =>
    res.redirect(`${frontendUrl()}/seller/login?error=${code}`);
  const verifier = req.cookies?.[VERIFIER_COOKIE];
  res.clearCookie(STATE_COOKIE, stateCookieOptionsFor(req));
  res.clearCookie(VERIFIER_COOKIE, stateCookieOptionsFor(req));
  if (!isGoogleAuthConfigured()) return fail("google_not_configured");
  const { code, state, error } = req.query;
  if (
    error ||
    !code ||
    !verifier ||
    !oauthStateMatches(state, req.cookies?.[STATE_COOKIE])
  ) {
    return fail("google_failed");
  }
  try {
    const idToken = await exchangeGoogleCode(String(code), verifier);
    const claims = await verifyGoogleIdToken(idToken);
    const seller = await authenticateGoogleSeller(claims);
    // One-time handoff instead of relying on the cross-host refresh
    // cookie alone (third-party on split hosts, blocked by strict
    // browsers): the SPA exchanges this code over XHR and receives
    // the access token in the body, exactly like email login. The
    // code is single-use, hashed at rest, and expires in 2 minutes.
    const handoffCode = createHandoffCode();
    await createGoogleHandoff(
      seller,
      hashHandoffCode(handoffCode),
      new Date(Date.now() + HANDOFF_TTL_MS),
    );
    return res.redirect(
      `${frontendUrl()}/seller/google/complete?code=${handoffCode}`,
    );
  } catch (err) {
    console.error(`[google] callback failed: ${err.message}`);
    return fail(
      err.code === "ROLE_MISMATCH" ? "google_admin_email" : "google_failed",
    );
  }
});

// POST /api/sellers/google/exchange   SPA trades the one-time handoff
// code for the session (access token in body + refresh cookie).
export const googleExchange = asyncHandler(async (req, res) => {
  const session = await exchangeGoogleHandoffService(req.body?.code, {
    hashCode: hashHandoffCode,
    matches: handoffCodeMatches,
  });
  return sendSession(req, res, 200, session, "Login successful");
});

// ─── Profile / verification / notifications ────────────────────────────
export const updateSellerProfile = asyncHandler(async (req, res) => {
  const admin = await updateSellerProfileService(req.admin._id, req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, { admin }, "Profile updated successfully"));
});

export const submitSellerVerification = asyncHandler(async (req, res) => {
  const admin = await submitVerificationService(
    req.admin._id,
    req.body,
    req.files || [],
  );
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { admin },
        "Verification submitted. Admin will review your information.",
      ),
    );
});

// POST /api/sellers/set-password   Google-only sellers add a password.
export const setSellerPassword = asyncHandler(async (req, res) => {
  const seller = await Admin.findById(req.admin._id).select("+password");
  if (!seller) throw new ApiError(404, "Seller not found");
  if (seller.password) {
    throw new ApiError(
      400,
      "This account already has a password. Use change password instead.",
    );
  }
  seller.password = req.body.newPassword;
  if (!seller.authProviders?.includes("password")) {
    seller.authProviders = [...(seller.authProviders || []), "password"];
  }
  seller.refreshToken = undefined;
  seller.tokenVersion = (seller.tokenVersion ?? 0) + 1;
  await seller.save();
  return res
    .status(200)
    .clearCookie(SELLER_COOKIE(), cookieOptionsFor(req))
    .json(
      new ApiResponse(
        200,
        {},
        "Password set successfully. Please log in again.",
      ),
    );
});

export const getNotifications = asyncHandler(async (req, res) => {
  const result = await listNotificationsService(req.admin._id);
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Notifications fetched successfully"));
});

export const markNotificationsRead = asyncHandler(async (req, res) => {
  const result = await markNotificationsReadService(
    req.admin._id,
    req.body?.ids,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Notifications marked as read"));
});

// ─── Password recovery (shared OTP flow) ───────────────────────────────
export const forgotSellerPassword = asyncHandler(async (req, res) => {
  const result = await forgotPasswordService({ email: req.body.email });
  return res.status(200).json(new ApiResponse(200, {}, result.message));
});
export const resendSellerOtp = asyncHandler(async (req, res) => {
  const result = await resendOtpService({ email: req.body.email });
  return res.status(200).json(new ApiResponse(200, {}, result.message));
});
export const verifySellerResetOtp = asyncHandler(async (req, res) => {
  const { resetToken } = await verifyResetOtpService(req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, { resetToken }, "Verification code confirmed"));
});
export const resetSellerPassword = asyncHandler(async (req, res) => {
  await resetPasswordService(req.body);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        {},
        "Password reset successfully. Please log in with your new password.",
      ),
    );
});

// ─── Admin: Seller Management (superadmin only, enforced in router) ───
export const getAllSellers = asyncHandler(async (req, res) => {
  const result = await listSellersService();
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Sellers fetched successfully"));
});
export const getSellerById = asyncHandler(async (req, res) => {
  const seller = await getSellerByIdService(req.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, { seller }, "Seller fetched successfully"));
});
const decide = (decision, message) =>
  asyncHandler(async (req, res) => {
    const seller = await decideSellerVerificationService(
      req.admin,
      req.params.id,
      decision,
      req.body?.reason,
    );
    return res.status(200).json(new ApiResponse(200, { seller }, message));
  });
export const approveSeller = decide("approve", "Seller verified successfully");
export const rejectSeller = decide("reject", "Seller verification rejected");
export const requestSellerInfo = decide(
  "needs_info",
  "More information requested from seller",
);

export const activateSeller = asyncHandler(async (req, res) => {
  const seller = await setSellerActiveStatusService(
    req.admin,
    req.params.id,
    true,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { seller }, "Seller activated successfully"));
});
export const deactivateSeller = asyncHandler(async (req, res) => {
  const seller = await setSellerActiveStatusService(
    req.admin,
    req.params.id,
    false,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { seller }, "Seller deactivated successfully"));
});
export const deleteSeller = asyncHandler(async (req, res) => {
  await deleteSellerService(req.admin, req.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, null, "Seller deleted successfully"));
});

// GET /api/sellers/:id/documents/:documentId   superadmin-only private
// document download. Never a public URL.
export const downloadSellerDocument = asyncHandler(async (req, res) => {
  const doc = await getSellerDocumentService(
    req.params.id,
    req.params.documentId,
  );
  const safeName = String(doc.originalName).replace(/[^\w.\- ]+/g, "_");
  res.setHeader("Content-Type", doc.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  res.setHeader("Cache-Control", "private, no-store");
  return res.send(doc.data);
});

export const getActivityLog = asyncHandler(async (req, res) => {
  const result = await listActivityLogService();
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Activity log fetched successfully"));
});
