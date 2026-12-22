// Seller registration, Google OAuth, verification and listing-review
// rules. No database/network: models are mocked, Google ID tokens are
// signed with a local RSA key and verified against a stub JWKS.
import test, { mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";

process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret-0123456789abcdef";
process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret-0123456789abcdef";
process.env.IMAGEKIT_PUBLIC_KEY ||= "test_public";
process.env.IMAGEKIT_PRIVATE_KEY ||= "test_private";
process.env.IMAGEKIT_URL_ENDPOINT ||= "https://ik.imagekit.io/test";
process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.GOOGLE_REDIRECT_URI =
  "http://localhost:5000/api/sellers/google/callback";

const { default: Admin } = await import("../src/models/admin.model.js");
const { default: Car } = await import("../src/models/car.model.js");
const { default: Notification } = await import(
  "../src/models/notification.model.js"
);
const { default: ActivityLog } = await import(
  "../src/models/activityLog.model.js"
);
const sellerService = await import("../src/services/seller.service.js");
const googleAuth = await import("../src/services/googleAuth.service.js");
const authService = await import("../src/services/auth.service.js");
const carService = await import("../src/services/car.service.js");

afterEach(() => mock.restoreAll());

const query = (result) => {
  const q = {
    select: () => q,
    sort: () => q,
    limit: () => q,
    lean: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
};

const makeSeller = (overrides = {}) => ({
  _id: "seller1",
  username: "Test Seller",
  email: "seller@test.local",
  role: "seller",
  isActive: true,
  emailVerified: false,
  verificationStatus: "unverified",
  authProviders: ["password"],
  tokenVersion: 0,
  failedLoginAttempts: 0,
  lockoutUntil: null,
  verificationDocuments: [],
  toPublicJSON() {
    return {
      _id: this._id,
      username: this.username,
      email: this.email,
      role: this.role === "manager" ? "seller" : this.role,
      verificationStatus: this.verificationStatus,
    };
  },
  async isPasswordCorrect() {
    return true;
  },
  async save() {
    return this;
  },
  ...overrides,
});

const mockNotifyDeps = () => {
  mock.method(Notification, "create", async (doc) => doc);
  mock.method(ActivityLog, "create", async (doc) => doc);
  mock.method(Admin, "find", () => query([]));
  // Notification email lookup: no address -> no SMTP attempt.
  mock.method(Admin, "findById", () => query(null));
};

// ─── Registration ──────────────────────────────────────────────────────

test("seller registration creates an active unverified seller, never an admin", async () => {
  mock.method(Admin, "findOne", () => query(null));
  let created;
  mock.method(Admin, "create", async (doc) => {
    created = doc;
    return makeSeller(doc);
  });
  const session = await sellerService.registerSellerService({
    name: "New Seller",
    email: "New@Test.local",
    password: "password123",
    role: "superadmin", // must be ignored
  });
  assert.equal(created.role, "seller");
  assert.equal(created.isActive, true);
  assert.equal(created.verificationStatus, "unverified");
  assert.equal(created.email, "new@test.local");
  assert.ok(session.accessToken);
  assert.ok(session.refreshToken);
  assert.equal(session.admin.role, "seller");
});

test("seller registration rejects a duplicate email generically", async () => {
  mock.method(Admin, "findOne", () => query(makeSeller()));
  await assert.rejects(
    sellerService.registerSellerService({
      name: "Dup",
      email: "seller@test.local",
      password: "password123",
    }),
    (err) => err.statusCode === 409,
  );
});

test("unverified seller can log in (dashboard access is not gated)", async () => {
  const seller = makeSeller({ emailVerified: false });
  mock.method(Admin, "findOne", () => query(seller));
  mock.method(Admin, "updateOne", async () => ({}));
  const session = await authService.loginAdminService({
    email: seller.email,
    password: "pw",
    expectedRole: "seller",
  });
  assert.ok(session.accessToken);
  assert.equal(session.admin.verificationStatus, "unverified");
});

test("legacy manager login migrates to verified seller", async () => {
  const manager = makeSeller({ role: "manager", emailVerified: true });
  mock.method(Admin, "findOne", () => query(manager));
  mock.method(Admin, "updateOne", async () => ({}));
  await authService.loginAdminService({
    email: manager.email,
    password: "pw",
    expectedRole: "seller",
  });
  assert.equal(manager.role, "seller");
  assert.equal(manager.verificationStatus, "verified");
});

// ─── Google OAuth ──────────────────────────────────────────────────────

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-kid", kty: "RSA" };
const b64url = (obj) =>
  Buffer.from(JSON.stringify(obj)).toString("base64url");
const signIdToken = (claims) => {
  const header = b64url({ alg: "RS256", kid: "test-kid", typ: "JWT" });
  const payload = b64url(claims);
  const signature = crypto
    .sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey)
    .toString("base64url");
  return `${header}.${payload}.${signature}`;
};
const jwksFetch = async () => ({
  ok: true,
  json: async () => ({ keys: [jwk] }),
});
const validClaims = (overrides = {}) => ({
  iss: "https://accounts.google.com",
  aud: process.env.GOOGLE_CLIENT_ID,
  exp: Math.floor(Date.now() / 1000) + 3600,
  sub: "google-sub-1",
  email: "google@test.local",
  email_verified: true,
  name: "Google Seller",
  picture: "https://example.com/avatar.png",
  ...overrides,
});

test("Google ID token verifies against JWKS (signature/iss/aud/exp)", async () => {
  const claims = await googleAuth.verifyGoogleIdToken(
    signIdToken(validClaims()),
    jwksFetch,
  );
  assert.equal(claims.googleId, "google-sub-1");
  assert.equal(claims.email, "google@test.local");
  assert.equal(claims.avatarUrl, "https://example.com/avatar.png");
});

test("Google ID token with wrong audience or unverified email is rejected", async () => {
  await assert.rejects(
    googleAuth.verifyGoogleIdToken(
      signIdToken(validClaims({ aud: "other-client" })),
      jwksFetch,
    ),
    (err) => err.statusCode === 401,
  );
  await assert.rejects(
    googleAuth.verifyGoogleIdToken(
      signIdToken(validClaims({ email_verified: false })),
      jwksFetch,
    ),
    (err) => err.statusCode === 401,
  );
  await assert.rejects(
    googleAuth.verifyGoogleIdToken("not.a.token", jwksFetch),
    (err) => err.statusCode === 401,
  );
});

test("Google sign-up creates an unverified seller with avatar", async () => {
  mock.method(Admin, "findOne", () => query(null));
  let created;
  mock.method(Admin, "create", async (doc) => {
    created = doc;
    return makeSeller({ ...doc, emailVerified: true });
  });
  const session = await sellerService.googleSellerService({
    googleId: "g1",
    email: "google@test.local",
    name: "Google Seller",
    avatarUrl: "https://example.com/avatar.png",
  });
  assert.equal(created.role, "seller");
  assert.equal(created.verificationStatus, "unverified");
  assert.deepEqual(created.authProviders, ["google"]);
  assert.ok(session.accessToken);
});

test("Google links to an existing password seller without touching password", async () => {
  const existing = makeSeller({ password: "hashed" });
  let call = 0;
  mock.method(Admin, "findOne", () => query(call++ === 0 ? null : existing));
  await sellerService.googleSellerService({
    googleId: "g2",
    email: existing.email,
    name: "Test Seller",
    avatarUrl: "",
  });
  assert.equal(existing.googleId, "g2");
  assert.equal(existing.password, "hashed");
  assert.deepEqual(existing.authProviders, ["password", "google"]);
});

test("Google sign-in with the superadmin email is rejected, never linked", async () => {
  const admin = makeSeller({ role: "superadmin" });
  let call = 0;
  mock.method(Admin, "findOne", () => query(call++ === 0 ? null : admin));
  await assert.rejects(
    sellerService.googleSellerService({
      googleId: "g3",
      email: admin.email,
      name: "Admin",
      avatarUrl: "",
    }),
    (err) => err.statusCode === 403 && err.code === "ROLE_MISMATCH",
  );
  assert.equal(admin.googleId, undefined);
});

// ─── Verification submission + admin decision ──────────────────────────

test("verification validation requires dealer business name and valid phone", () => {
  const { errors } = sellerService.validateVerificationData({
    username: "A",
    phone: "abc",
    address: "",
    city: "",
    province: "",
    sellerType: "dealer",
    businessName: "",
  });
  assert.ok(errors.length >= 5);
  const ok = sellerService.validateVerificationData({
    username: "Full Name",
    phone: "+93 770 000 000",
    address: "Street 1, District 2",
    city: "Herat",
    province: "Herat",
    sellerType: "individual",
  });
  assert.deepEqual(ok.errors, []);
});

test("verification submission moves seller to pending", async () => {
  mockNotifyDeps();
  const seller = makeSeller();
  mock.method(Admin, "findOne", () => query(seller));
  const updated = await sellerService.submitVerificationService(
    seller._id,
    {
      username: "Full Name",
      phone: "+93770000000",
      address: "Street 1, District 2",
      city: "Herat",
      province: "Herat",
      sellerType: "individual",
    },
    [],
  );
  assert.equal(seller.verificationStatus, "pending");
  assert.equal(updated.verificationStatus, "pending");
});

test("admin approve verifies; reject/request-info require a reason", async () => {
  mockNotifyDeps();
  const seller = makeSeller({ verificationStatus: "pending" });
  mock.method(Admin, "findOne", () => query(seller));
  // Valid ObjectId so the id guard passes; findOne is mocked anyway.
  const sellerId = "507f1f77bcf86cd799439011";
  const admin = { _id: "507f1f77bcf86cd799439012", role: "superadmin" };

  await assert.rejects(
    sellerService.decideSellerVerificationService(admin, sellerId, "reject", ""),
    (err) => err.statusCode === 400,
  );
  const approved = await sellerService.decideSellerVerificationService(
    admin,
    sellerId,
    "approve",
  );
  assert.equal(approved.verificationStatus, "verified");

  seller.verificationStatus = "pending";
  const rejected = await sellerService.decideSellerVerificationService(
    admin,
    sellerId,
    "reject",
    "Documents are unreadable",
  );
  assert.equal(rejected.verificationStatus, "rejected");
  assert.equal(seller.verificationDecisionReason, "Documents are unreadable");
});

// ─── Listing permissions + review ──────────────────────────────────────

test("unverified seller cannot create a listing (backend gate)", async () => {
  const seller = makeSeller();
  mock.method(Admin, "findById", () => query(seller));
  await assert.rejects(
    carService.createCarService({}, [], seller._id, null, null, null, {
      _id: seller._id,
      role: "seller",
    }),
    (err) => err.statusCode === 403 && err.code === "SELLER_NOT_VERIFIED",
  );
});

test("verified seller passes the gate (fails later on image minimum)", async () => {
  const seller = makeSeller({ verificationStatus: "verified" });
  mock.method(Admin, "findById", () => query(seller));
  await assert.rejects(
    carService.createCarService({}, [], seller._id, null, null, null, {
      _id: seller._id,
      role: "seller",
    }),
    (err) => err.code !== "SELLER_NOT_VERIFIED",
  );
});

test("public review filter excludes pending and rejected listings", () => {
  assert.deepEqual(carService.PUBLIC_REVIEW_FILTER, {
    reviewStatus: { $nin: ["pending", "rejected"] },
  });
  // New cars default to approved (admin/legacy behaviour preserved);
  // the seller path explicitly sets pending in createCarService.
  assert.equal(Car.schema.path("reviewStatus").defaultValue, "approved");
});

test("admin listing review: reject needs reason, approve publishes", async () => {
  mockNotifyDeps();
  const car = {
    _id: "507f1f77bcf86cd799439013",
    title: "Toyota Corolla",
    createdBy: "507f1f77bcf86cd799439011",
    reviewStatus: "pending",
    async save() {
      return this;
    },
    toObject() {
      return { ...this };
    },
  };
  mock.method(Car, "findById", async () => car);
  const admin = { _id: "507f1f77bcf86cd799439012", role: "superadmin" };

  await assert.rejects(
    carService.reviewCarService(admin, car._id, "reject", ""),
    (err) => err.statusCode === 400,
  );
  const approved = await carService.reviewCarService(admin, car._id, "approve");
  assert.equal(approved.reviewStatus, "approved");
  const rejected = await carService.reviewCarService(
    admin,
    car._id,
    "reject",
    "Photos do not match the vehicle",
  );
  assert.equal(rejected.reviewStatus, "rejected");
  assert.equal(rejected.reviewReason, "Photos do not match the vehicle");
});
