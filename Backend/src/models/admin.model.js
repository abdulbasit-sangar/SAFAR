import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const adminSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Username is required"],
      trim: true,
      minlength: [3, "Username must be at least 3 characters"],
      maxlength: [80, "Username must not exceed 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    password: {
      type: String,
      // Required for password accounts; Google-only sellers have no
      // password until they set one in Account Settings.
      required: [
        function () {
          return !this.googleId;
        },
        "Password is required",
      ],
      minlength: [8, "Password must be at least 8 characters"],
      maxlength: [128, "Password must not exceed 128 characters"],
      select: false,
    },
    role: {
      type: String,
      // "manager" is the legacy value for what is now a Seller. It stays
      // in the enum so existing accounts keep loading; auth normalizes
      // it to "seller" and the migration script rewrites it permanently.
      enum: ["superadmin", "manager", "seller"],
      default: "superadmin",
      index: true,
    },
    // ─── Seller profile / verification ────────────────────────────────
    avatarUrl: { type: String, trim: true, maxlength: 500 },
    googleId: { type: String, trim: true, select: false },
    // One-time Google session handoff: only the SHA-256 hash of the
    // short-lived code is stored; cleared on first exchange.
    googleHandoffHash: { type: String, select: false },
    googleHandoffExpiresAt: { type: Date, select: false },
    authProviders: {
      type: [String],
      enum: ["password", "google"],
      default: ["password"],
    },
    phone: { type: String, trim: true, maxlength: 30 },
    address: { type: String, trim: true, maxlength: 300 },
    city: { type: String, trim: true, maxlength: 100 },
    province: { type: String, trim: true, maxlength: 100 },
    sellerType: {
      type: String,
      enum: ["individual", "dealer"],
    },
    businessName: { type: String, trim: true, maxlength: 150 },
    businessDetails: { type: String, trim: true, maxlength: 1000 },
    // Separate from paid membership and from emailVerified/isActive:
    // unverified -> pending (submitted) -> verified | rejected | needs_info
    verificationStatus: {
      type: String,
      enum: ["unverified", "pending", "verified", "rejected", "needs_info"],
      default: "unverified",
      index: true,
    },
    verificationSubmittedAt: { type: Date },
    verificationReviewedAt: { type: Date },
    verificationReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
    },
    verificationDecisionReason: { type: String, trim: true, maxlength: 1000 },
    // Metadata only — the files themselves live in SellerDocument.
    verificationDocuments: {
      type: [
        {
          documentId: { type: mongoose.Schema.Types.ObjectId },
          originalName: { type: String, trim: true },
          mimeType: { type: String, trim: true },
          size: { type: Number },
          uploadedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    emailVerified: {
      type: Boolean,
      default: true,
    },
    // True ONLY for new email/password seller registrations that still
    // owe the 6-digit email code. Existing accounts (created before the
    // code flow, legacy managers, superadmin, Google sellers) never have
    // this set, so they are treated as email-verified and never locked
    // out. Cleared when the code is confirmed (or Google links).
    emailVerificationPending: {
      type: Boolean,
      default: false,
    },
    // Set atomically when the one-time welcome email is claimed for
    // sending (new Google account, or email/password after code
    // verification). Existing accounts never have it set by sign-in,
    // and the claim prevents duplicate welcome emails on retries.
    welcomeEmailSentAt: { type: Date },
    // SECURITY FIX: refreshToken now stores ONLY a SHA-256 hash of the
    // refresh token (see auth.service.js). Field name is kept so existing
    // `.select("+refreshToken")` calls keep working. All existing
    // plaintext refresh tokens become invalid on deploy — admins must
    // log in again once. That is intentional.
    refreshToken: {
      type: String,
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // SECURITY FIX: Incremented on logout, password change, password
    // reset and deactivation. verifyJWT rejects access tokens whose
    // tokenVersion does not match, so those events now revoke access
    // tokens immediately instead of leaving a 15-minute window.
    tokenVersion: {
      type: Number,
      default: 0,
    },
    // SECURITY FIX: Per-account login lockout.
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockoutUntil: {
      type: Date,
      default: null,
    },
    lastLogin: {
      type: Date,
    },
    // SECURITY FIX: One-time-setup atomicity. registerAdminService sets
    // this flag on the initial Super Admin; the partial unique index
    // below makes the claim atomic across concurrent requests AND
    // backend instances — concurrent losers get E11000 (duplicate key)
    // instead of creating a second admin. The partial filter means
    // ordinary admins/managers (flag unset) are never constrained.
    // No default: the path stays unset (and unindexed) unless set.
    initialSuperAdmin: {
      type: Boolean,
    },
  },
  { timestamps: true },
);

adminSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  const saltRounds = 12;
  this.password = await bcrypt.hash(this.password, saltRounds);
  next();
});

adminSchema.methods.isPasswordCorrect = async function (candidatePassword) {
  if (!this.password || !candidatePassword) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

// Legacy manager accounts ARE sellers now.
adminSchema.methods.effectiveRole = function () {
  return this.role === "manager" ? "seller" : this.role;
};

adminSchema.methods.toPublicJSON = function () {
  const role = this.effectiveRole();
  return {
    _id: this._id,
    username: this.username,
    email: this.email,
    role,
    isActive: this.isActive,
    // Existing sellers/managers predate the email-code flow: unless a
    // code is explicitly pending, their email counts as verified.
    emailVerified:
      role === "superadmin"
        ? this.emailVerified
        : Boolean(this.emailVerified || !this.emailVerificationPending),
    emailVerificationPending: Boolean(this.emailVerificationPending),
    // Seller profile + verification state. The dashboard banner, the
    // Create Listing gate and My Profile all read these from /me and
    // from login/register responses — omitting them made verified
    // sellers look unverified forever (frontend defaulted the status).
    avatarUrl: this.avatarUrl || "",
    phone: this.phone || "",
    address: this.address || "",
    city: this.city || "",
    province: this.province || "",
    sellerType: this.sellerType || "",
    businessName: this.businessName || "",
    businessDetails: this.businessDetails || "",
    authProviders: this.authProviders || ["password"],
    verificationStatus: this.verificationStatus || "unverified",
    verificationDecisionReason: this.verificationDecisionReason || "",
    verificationSubmittedAt: this.verificationSubmittedAt || null,
    verificationReviewedAt: this.verificationReviewedAt || null,
    lastLogin: this.lastLogin,
    createdAt: this.createdAt,
  };
};

// Partial unique index: at most one Admin document may carry
// initialSuperAdmin: true. This is the database-enforced guarantee
// behind one-time setup — it holds across processes and backend
// instances, unlike the application-level count check in
// registerAdminService (which remains as a cheap fast path).
// Defined BEFORE mongoose.model() so autoIndex and createIndexes()
// both pick it up.
adminSchema.index(
  { initialSuperAdmin: 1 },
  {
    unique: true,
    partialFilterExpression: { initialSuperAdmin: true },
    name: "initial_superadmin_singleton",
  },
);

// One Google account can link to at most one SAFAR account.
adminSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: "string" } },
    name: "google_id_unique",
  },
);

const Admin = mongoose.models.Admin || mongoose.model("Admin", adminSchema);

export default Admin;
