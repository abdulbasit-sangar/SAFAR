import mongoose from "mongoose";
import Admin from "../models/admin.model.js";
import SellerDocument from "../models/sellerDocument.model.js";
import Notification from "../models/notification.model.js";
import ActivityLog from "../models/activityLog.model.js";
import { ApiError } from "../utils/apiHelpers.js";
import { generateTokenPair } from "../utils/tokenUtils.js";
import { hashSecret } from "../utils/otpUtils.js";
import {
  notifyUser,
  notifySuperadmins,
  logActivity,
} from "./notification.service.js";
import {
  sendSellerEmailCode,
  verifySellerEmailCodeService,
} from "./emailCode.service.js";
import { sendWelcomeEmailOnce } from "./welcomeEmail.service.js";

// Sellers live in the Admin collection with role "seller" (legacy
// "manager" accounts are the same people   see admin.model.js). This
// reuses verifyJWT, token/session handling, password reset and
// Car.createdBy instead of duplicating an auth system.

export const issueSellerSession = async (seller) => {
  const { accessToken, refreshToken } = generateTokenPair({
    _id: seller._id,
    email: seller.email,
    role: "seller",
    tokenVersion: seller.tokenVersion ?? 0,
  });
  seller.refreshToken = hashSecret(refreshToken);
  seller.lastLogin = new Date();
  seller.failedLoginAttempts = 0;
  seller.lockoutUntil = null;
  await seller.save({ validateBeforeSave: false });
  return { admin: seller.toPublicJSON(), accessToken, refreshToken };
};

// ─── Registration (email/password) ─────────────────────────────────────
// No admin approval to CREATE an account, but the email must be proven
// first: registration creates the seller with emailVerificationPending,
// emails a 6-digit code, and issues NO session. Confirming the code
// (verifySellerEmailService below) opens the dashboard. Seller-profile
// verification then gates publishing, as before.
export const registerSellerService = async (
  { username, name, email, password },
  deps = {},
) => {
  const displayName = (name || username || "").trim();
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await Admin.findOne({ email: normalizedEmail });
  if (existing) {
    // Generic on purpose   do not reveal which role owns the email.
    throw new ApiError(
      409,
      "Registration could not be completed with these details",
    );
  }
  let seller;
  try {
    seller = await Admin.create({
      username: displayName,
      email: normalizedEmail,
      password,
      role: "seller", // hard-coded: registration can never create an admin
      authProviders: ["password"],
      emailVerified: false,
      emailVerificationPending: true,
      isActive: true,
      verificationStatus: "unverified",
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new ApiError(
        409,
        "Registration could not be completed with these details",
      );
    }
    throw err;
  }
  // The account exists either way; if the mail cannot go out (SMTP
  // down / not configured in production) say so honestly via codeSent
  // instead of pretending   the seller can resend from the code step,
  // and signing in routes them back to it.
  let codeSent = false;
  try {
    const result = await sendSellerEmailCode(seller, deps);
    codeSent = result.sent || result.skippedCooldown;
  } catch (err) {
    console.error(`[email-code] registration code failed: ${err.message}`);
  }
  return {
    emailVerificationRequired: true,
    email: seller.email,
    codeSent,
  };
};

// ─── Email-code confirmation -> dashboard session ──────────────────────
export const verifySellerEmailService = async ({ email, code }, deps = {}) => {
  const seller = await verifySellerEmailCodeService({ email, code });
  // Brand-new email/password account is now verified: one-time welcome
  // email (claimed atomically; failure never blocks the session).
  await sendWelcomeEmailOnce(seller, deps);
  return issueSellerSession(seller);
};

// ─── Google sign-in / registration ─────────────────────────────────────
// Claims are already verified (signature/iss/aud/exp/email_verified).
// Linking rules:
//  - known googleId            -> that seller signs in
//  - email of a seller/manager -> link Google to it (password untouched)
//  - email of the superadmin   -> rejected, never linked, no session
//  - new email                 -> new unverified seller account
// Authenticates/links/creates the seller WITHOUT issuing a session.
// The OAuth callback stores a one-time handoff code on this record;
// the session is issued when the SPA exchanges that code.
export const authenticateGoogleSeller = async (
  { googleId, email, name, avatarUrl },
  deps = {},
) => {
  let seller = await Admin.findOne({ googleId }).select(
    "+googleId +refreshToken",
  );
  if (!seller) {
    seller = await Admin.findOne({ email }).select("+googleId +refreshToken");
    if (seller && seller.role === "superadmin") {
      throw new ApiError(
        403,
        "This email belongs to an admin account. Please use the admin sign-in.",
        [],
        "ROLE_MISMATCH",
      );
    }
    if (seller) {
      if (seller.googleId && seller.googleId !== googleId) {
        throw new ApiError(
          409,
          "This email is already linked to a different Google account.",
        );
      }
      seller.googleId = googleId;
      if (!seller.authProviders?.includes("google")) {
        seller.authProviders = [...(seller.authProviders || []), "google"];
      }
    }
  }
  if (!seller) {
    try {
      seller = await Admin.create({
        username: (name || email.split("@")[0]).slice(0, 80),
        email,
        googleId,
        avatarUrl: avatarUrl || undefined,
        role: "seller",
        authProviders: ["google"],
        emailVerified: true, // Google verified it (claim checked earlier)
        emailVerificationPending: false,
        isActive: true,
        verificationStatus: "unverified",
      });
    } catch (err) {
      if (err && err.code === 11000) {
        throw new ApiError(
          409,
          "Registration could not be completed with these details",
        );
      }
      throw err;
    }
    // Brand-new Google account: one-time welcome email, immediately.
    // Existing/linked accounts below never trigger it.
    await sendWelcomeEmailOnce(seller, deps);
    return seller;
  }
  if (!seller.isActive) {
    throw new ApiError(
      403,
      "Your account has been deactivated. Please contact the main admin.",
      [],
      "ACCOUNT_DEACTIVATED",
    );
  }
  // Legacy manager signing in with Google becomes a verified seller
  // (they were already activated by the superadmin under the old flow).
  if (seller.role === "manager") {
    seller.role = "seller";
    if (seller.verificationStatus === "unverified") {
      seller.verificationStatus = "verified";
    }
  }
  // Google proved this email, so a pending email code is satisfied too.
  seller.emailVerified = true;
  seller.emailVerificationPending = false;
  // Keep the Google profile picture current, without overwriting a
  // custom avatar the seller uploaded themselves.
  if (
    avatarUrl &&
    (!seller.avatarUrl || seller.avatarUrl.includes("googleusercontent.com"))
  ) {
    seller.avatarUrl = avatarUrl;
  }
  if (
    name &&
    (!seller.username || seller.username === seller.email.split("@")[0])
  ) {
    seller.username = name.slice(0, 80);
  }
  await seller.save({ validateBeforeSave: false });
  return seller;
};

export const googleSellerService = async (claims) =>
  issueSellerSession(await authenticateGoogleSeller(claims));

// Stores the hashed one-time handoff code on the seller record.
export const createGoogleHandoff = async (seller, codeHash, expiresAt) => {
  seller.googleHandoffHash = codeHash;
  seller.googleHandoffExpiresAt = expiresAt;
  await seller.save({ validateBeforeSave: false });
};

// Exchanges a handoff code for a full session. Single-use: the stored
// hash is cleared before the session is issued, expired or replayed
// codes are rejected with the same generic message.
export const exchangeGoogleHandoffService = async (
  code,
  { hashCode, matches },
) => {
  const fail = () => {
    throw new ApiError(401, "Google sign-in failed. Please try again.");
  };
  if (!code || typeof code !== "string") fail();
  const seller = await Admin.findOne({
    googleHandoffHash: hashCode(code),
  }).select("+googleHandoffHash +googleHandoffExpiresAt +refreshToken");
  if (!seller || !matches(code, seller.googleHandoffHash)) fail();
  const expired =
    !seller.googleHandoffExpiresAt ||
    seller.googleHandoffExpiresAt.getTime() <= Date.now();
  seller.googleHandoffHash = undefined;
  seller.googleHandoffExpiresAt = undefined;
  if (expired || !seller.isActive || seller.role === "superadmin") {
    await seller.save({ validateBeforeSave: false });
    fail();
  }
  return issueSellerSession(seller);
};

// ─── Basic profile ─────────────────────────────────────────────────────
const PROFILE_FIELDS = [
  "username",
  "phone",
  "address",
  "city",
  "province",
  "sellerType",
  "businessName",
  "businessDetails",
  "avatarUrl",
];

export const updateSellerProfileService = async (sellerId, data = {}) => {
  const seller = await Admin.findOne({
    _id: sellerId,
    role: { $in: ["seller", "manager"] },
  });
  if (!seller) throw new ApiError(404, "Seller not found");
  for (const field of PROFILE_FIELDS) {
    if (data[field] !== undefined) seller[field] = data[field];
  }
  await seller.save();
  return seller.toPublicJSON();
};

// ─── Verification submission ───────────────────────────────────────────
const PHONE_PATTERN = /^\+?[0-9\s\-()]{7,20}$/;

export const validateVerificationData = (data = {}) => {
  const errors = [];
  const clean = {
    username: String(data.username || data.fullName || "").trim(),
    phone: String(data.phone || "").trim(),
    address: String(data.address || "").trim(),
    city: String(data.city || "").trim(),
    province: String(data.province || "").trim(),
    sellerType: String(data.sellerType || "").trim(),
    businessName: String(data.businessName || "").trim(),
    businessDetails: String(data.businessDetails || "").trim(),
  };
  if (clean.username.length < 2) errors.push("Full name is required");
  if (!PHONE_PATTERN.test(clean.phone))
    errors.push("A valid phone number is required");
  if (clean.address.length < 5) errors.push("Complete address is required");
  if (!clean.city) errors.push("City is required");
  if (!clean.province) errors.push("Province is required");
  if (!["individual", "dealer"].includes(clean.sellerType)) {
    errors.push("Seller type is required");
  }
  if (clean.sellerType === "dealer" && !clean.businessName) {
    errors.push("Business name is required for dealers");
  }
  return { clean, errors };
};

export const submitVerificationService = async (sellerId, data, files = []) => {
  const seller = await Admin.findOne({
    _id: sellerId,
    role: { $in: ["seller", "manager"] },
  });
  if (!seller) throw new ApiError(404, "Seller not found");
  if (seller.verificationStatus === "verified") {
    throw new ApiError(400, "Your seller account is already verified.");
  }
  if (seller.verificationStatus === "pending") {
    throw new ApiError(400, "Your verification is already pending review.");
  }
  const { clean, errors } = validateVerificationData(data);
  if (errors.length) throw new ApiError(400, "Validation failed", errors);

  const storedDocs = [];
  for (const file of files) {
    const doc = await SellerDocument.create({
      seller: seller._id,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      data: file.buffer,
    });
    storedDocs.push({
      documentId: doc._id,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
      uploadedAt: doc.createdAt,
    });
  }

  Object.assign(seller, clean);
  if (storedDocs.length) {
    seller.verificationDocuments = [
      ...(seller.verificationDocuments || []),
      ...storedDocs,
    ];
  }
  seller.verificationStatus = "pending";
  seller.verificationSubmittedAt = new Date();
  seller.verificationDecisionReason = "";
  await seller.save();

  await notifySuperadmins({
    type: "seller_verification_submitted",
    title: "New seller verification submitted",
    message: `${seller.username} (${seller.email}) submitted seller verification for review.`,
    link: "/admin/sellers",
  });
  await logActivity({
    actor: seller._id,
    actorRole: "seller",
    action: "seller.verification_submitted",
    targetType: "seller",
    targetId: seller._id,
    details: `Verification submitted (${clean.sellerType})`,
  });
  return seller.toPublicJSON();
};

// ─── Admin: Seller Management ──────────────────────────────────────────
const SELLER_ROLES = ["seller", "manager"];

export const listSellersService = async () => {
  const sellers = await Admin.find({ role: { $in: SELLER_ROLES } })
    .sort({ createdAt: -1 })
    .lean();
  return {
    sellers: sellers.map((s) => ({
      ...s,
      role: "seller",
      password: undefined,
      refreshToken: undefined,
      googleId: undefined,
      hasPassword: (s.authProviders || []).includes("password"),
    })),
  };
};

export const getSellerByIdService = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id))
    throw new ApiError(404, "Seller not found");
  const seller = await Admin.findOne({ _id: id, role: { $in: SELLER_ROLES } });
  if (!seller) throw new ApiError(404, "Seller not found");
  return seller.toPublicJSON();
};

const DECISIONS = {
  approve: { status: "verified", action: "seller.verification_approved" },
  reject: { status: "rejected", action: "seller.verification_rejected" },
  needs_info: {
    status: "needs_info",
    action: "seller.verification_needs_info",
  },
};

export const decideSellerVerificationService = async (
  admin,
  id,
  decision,
  reason = "",
) => {
  const config = DECISIONS[decision];
  if (!config) throw new ApiError(400, "Invalid verification decision");
  const cleanReason = String(reason || "").trim();
  if (decision !== "approve" && !cleanReason) {
    throw new ApiError(
      400,
      "A reason is required when rejecting or requesting more information.",
    );
  }
  if (!mongoose.Types.ObjectId.isValid(id))
    throw new ApiError(404, "Seller not found");
  const seller = await Admin.findOne({ _id: id, role: { $in: SELLER_ROLES } });
  if (!seller) throw new ApiError(404, "Seller not found");

  if (seller.role === "manager") seller.role = "seller";
  seller.verificationStatus = config.status;
  seller.verificationReviewedAt = new Date();
  seller.verificationReviewedBy = admin._id;
  seller.verificationDecisionReason = decision === "approve" ? "" : cleanReason;
  await seller.save({ validateBeforeSave: false });

  const messages = {
    approve: {
      title: "Seller account verified",
      message:
        "Your seller account has been verified. You can now create listings; each listing is reviewed by admin before it is published.",
    },
    reject: {
      title: "Seller verification rejected",
      message: `Your seller verification was rejected. Reason: ${cleanReason}`,
    },
    needs_info: {
      title: "More information needed for verification",
      message: `Admin needs more information to verify your seller account: ${cleanReason}`,
    },
  };
  await notifyUser({
    recipient: seller._id,
    type: config.action,
    title: messages[decision].title,
    message: messages[decision].message,
    link: "/seller/dashboard",
    email: true,
  });
  await logActivity({
    actor: admin._id,
    actorRole: admin.role,
    action: config.action,
    targetType: "seller",
    targetId: seller._id,
    details: cleanReason || `Seller ${seller.email} verified`,
  });
  return seller.toPublicJSON();
};

export const setSellerActiveStatusService = async (admin, id, isActive) => {
  if (!mongoose.Types.ObjectId.isValid(id))
    throw new ApiError(404, "Seller not found");
  const seller = await Admin.findOne({ _id: id, role: { $in: SELLER_ROLES } });
  if (!seller) throw new ApiError(404, "Seller not found");
  seller.isActive = isActive;
  if (!isActive) {
    seller.refreshToken = undefined;
    seller.tokenVersion = (seller.tokenVersion ?? 0) + 1;
  }
  await seller.save({ validateBeforeSave: false });
  await logActivity({
    actor: admin._id,
    actorRole: admin.role,
    action: isActive ? "seller.activated" : "seller.deactivated",
    targetType: "seller",
    targetId: seller._id,
    details: `Seller ${seller.email} ${isActive ? "activated" : "deactivated"}`,
  });
  return seller.toPublicJSON();
};

export const deleteSellerService = async (admin, id) => {
  if (!mongoose.Types.ObjectId.isValid(id))
    throw new ApiError(404, "Seller not found");
  const seller = await Admin.findOne({ _id: id, role: { $in: SELLER_ROLES } });
  if (!seller) throw new ApiError(404, "Seller not found");
  await SellerDocument.deleteMany({ seller: seller._id });
  await Admin.findByIdAndDelete(id);
  await logActivity({
    actor: admin._id,
    actorRole: admin.role,
    action: "seller.deleted",
    targetType: "seller",
    targetId: seller._id,
    details: `Seller ${seller.email} deleted`,
  });
};

export const getSellerDocumentService = async (sellerId, documentId) => {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    throw new ApiError(404, "Document not found");
  }
  const doc = await SellerDocument.findOne({
    _id: documentId,
    seller: sellerId,
  })
    .select("+data")
    .lean();
  if (!doc) throw new ApiError(404, "Document not found");
  return doc;
};

// ─── Notifications / activity log ──────────────────────────────────────
export const listNotificationsService = async (userId) => {
  const notifications = await Notification.find({ recipient: userId })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return { notifications, unreadCount };
};

export const markNotificationsReadService = async (userId, ids) => {
  const filter = { recipient: userId, isRead: false };
  if (Array.isArray(ids) && ids.length) {
    filter._id = {
      $in: ids.filter((id) => mongoose.Types.ObjectId.isValid(id)),
    };
  }
  await Notification.updateMany(filter, { $set: { isRead: true } });
  return listNotificationsService(userId);
};

export const listActivityLogService = async () => {
  const entries = await ActivityLog.find({})
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("actor", "username email role")
    .lean();
  return { entries };
};
