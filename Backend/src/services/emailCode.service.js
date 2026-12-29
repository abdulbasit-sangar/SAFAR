import Admin from "../models/admin.model.js";
import EmailVerificationOtp from "../models/emailVerificationOtp.model.js";
import { ApiError } from "../utils/apiHelpers.js";
import {
  generateOtp,
  hashSecret,
  safeCompareHashes,
} from "../utils/otpUtils.js";
import {
  isEmailConfigured,
  sendSellerEmailVerificationOtpEmail,
} from "./email.service.js";

// Email-code verification for NEW email/password seller registrations.
// The 6-digit code is stored only as an HMAC hash (otpUtils.hashSecret),
// expires in 10 minutes, allows 5 attempts, and can be resent at most
// once a minute per account (plus the route rate limiters).
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_CODE_RESEND_COOLDOWN_MS = 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

const latestCodeQuery = (adminId) =>
  EmailVerificationOtp.findOne({ adminId, used: false })
    .select("+otpHash")
    .sort({ createdAt: -1 });

/**
 * Create + email a fresh code for a pending seller.
 * - Inside the resend cooldown: sends nothing, reports skippedCooldown
 *   (callers answer generically so account existence is not leaked).
 * - SMTP not configured in production: throws 503   never fake success.
 * - SMTP not configured in development: logs the code to the server
 *   console so local sign-up can be completed, and says so.
 */
export const sendSellerEmailCode = async (seller, { sendEmail } = {}) => {
  const existing = await latestCodeQuery(seller._id);
  if (
    existing?.createdAt &&
    Date.now() - new Date(existing.createdAt).getTime() <
      EMAIL_CODE_RESEND_COOLDOWN_MS &&
    new Date(existing.expiresAt).getTime() > Date.now()
  ) {
    return { sent: false, skippedCooldown: true, devLogged: false };
  }

  const otp = generateOtp();
  await EmailVerificationOtp.deleteMany({ adminId: seller._id, used: false });
  await EmailVerificationOtp.create({
    adminId: seller._id,
    otpHash: hashSecret(otp),
    expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
    attempts: 0,
    used: false,
  });

  const mailer = sendEmail || sendSellerEmailVerificationOtpEmail;
  if (!sendEmail && !isEmailConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(
        503,
        "Email verification is not available right now. Please try again later or contact support.",
        [],
        "EMAIL_NOT_CONFIGURED",
      );
    }
    console.warn(
      `[email-code] SMTP not configured (development only)   verification code for ${seller.email}: ${otp}`,
    );
    return { sent: true, skippedCooldown: false, devLogged: true };
  }

  await mailer({ to: seller.email, otp });
  return { sent: true, skippedCooldown: false, devLogged: false };
};

/**
 * Resend entry point (public endpoint). Always answers generically:
 * only a seller account that still owes a code actually gets one.
 */
export const resendSellerEmailCodeService = async ({ email }, deps = {}) => {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const seller = await Admin.findOne({ email: normalizedEmail });
  if (
    seller &&
    (seller.role === "seller" || seller.role === "manager") &&
    seller.emailVerificationPending &&
    seller.isActive
  ) {
    try {
      await sendSellerEmailCode(seller, deps);
    } catch (err) {
      // Production SMTP missing must be visible, not silently generic.
      if (err?.code === "EMAIL_NOT_CONFIGURED") throw err;
      console.error(`[email-code] resend failed: ${err.message}`);
      throw new ApiError(
        503,
        "Email verification is not available right now. Please try again later or contact support.",
        [],
        "EMAIL_NOT_CONFIGURED",
      );
    }
  }
  return {
    message:
      "If this email needs verification, a verification code has been sent.",
  };
};

/**
 * Confirm the code. On success the account is email-verified and the
 * caller issues the dashboard session. Wrong/expired/used codes all
 * fail generically; 5 wrong attempts burn the code.
 */
export const verifySellerEmailCodeService = async ({ email, code }) => {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const seller = await Admin.findOne({ email: normalizedEmail });
  if (!seller || (seller.role !== "seller" && seller.role !== "manager")) {
    throw new ApiError(400, "Invalid or expired verification code");
  }
  if (!seller.emailVerificationPending) {
    throw new ApiError(400, "This email is already verified. Please log in.");
  }
  if (!seller.isActive) {
    throw new ApiError(
      403,
      "Your account has been deactivated. Please contact the main admin.",
      [],
      "ACCOUNT_DEACTIVATED",
    );
  }

  const record = await latestCodeQuery(seller._id);
  if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
    throw new ApiError(400, "Invalid or expired verification code");
  }
  if ((record.attempts ?? 0) >= EMAIL_CODE_MAX_ATTEMPTS) {
    record.used = true;
    await record.save();
    throw new ApiError(429, "Too many attempts. Please request a new code.");
  }

  const candidateHash = hashSecret(String(code || "").trim());
  if (!safeCompareHashes(candidateHash, record.otpHash)) {
    record.attempts = (record.attempts ?? 0) + 1;
    if (record.attempts >= EMAIL_CODE_MAX_ATTEMPTS) record.used = true;
    await record.save();
    throw new ApiError(400, "Invalid or expired verification code");
  }

  record.used = true;
  await record.save();
  seller.emailVerified = true;
  seller.emailVerificationPending = false;
  await seller.save({ validateBeforeSave: false });
  return seller;
};
