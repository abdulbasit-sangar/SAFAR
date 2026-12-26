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
const emailCodeService = await import("../src/services/emailCode.service.js");
const { default: EmailVerificationOtp } = await import(
  "../src/models/emailVerificationOtp.model.js"
);
const { hashSecret } = await import("../src/utils/otpUtils.js");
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

const mockEmailCodeStore = (existing = null) => {
  const store = { existing, created: null };
  mock.method(EmailVerificationOtp, "findOne", () => query(store.existing));
  mock.method(EmailVerificationOtp, "deleteMany", async () => ({}));
  mock.method(EmailVerificationOtp, "create", async (doc) => {
    store.created = { ...doc, createdAt: new Date(), async save() { return this; } };
    store.existing = store.created;
    return store.created;
  });
  return store;
};

test("seller registration emails a code and issues NO session until verified", async () => {
  mock.method(Admin, "findOne", () => query(null));
  let created;
  mock.method(Admin, "create", async (doc) => {
    created = doc;
    return makeSeller(doc);
  });
  const store = mockEmailCodeStore();
  const sent = [];
  const result = await sellerService.registerSellerService(
    {
      name: "New Seller",
      email: "New@Test.local",
      password: "password123",
      role: "superadmin", // must be ignored
    },
    { sendEmail: async (mail) => sent.push(mail) },
  );
  assert.equal(created.role, "seller");
  assert.equal(created.isActive, true);
  assert.equal(created.verificationStatus, "unverified");
  assert.equal(created.email, "new@test.local");
  assert.equal(created.emailVerified, false);
  assert.equal(created.emailVerificationPending, true);
  assert.equal(result.emailVerificationRequired, true);
  assert.equal(result.codeSent, true);
  assert.equal(result.accessToken, undefined);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "new@test.local");
  assert.match(sent[0].otp, /^\d{6}$/);
  // Stored hashed, never plaintext; ~10 minute expiry.
  assert.equal(store.created.otpHash, hashSecret(sent[0].otp));
  assert.notEqual(store.created.otpHash, sent[0].otp);
  const ttl = store.created.expiresAt.getTime() - Date.now();
  assert.ok(ttl > 9 * 60 * 1000 && ttl <= 10 * 60 * 1000);
});

test("correct email code activates the seller and opens a session", async () => {
  const seller = makeSeller({
    emailVerified: false,
    emailVerificationPending: true,
  });
  mock.method(Admin, "findOne", () => query(seller));
  mockEmailCodeStore({
    adminId: seller._id,
    otpHash: hashSecret("123456"),
    expiresAt: new Date(Date.now() + 60 * 1000),
    attempts: 0,
    used: false,
    createdAt: new Date(),
    async save() { return this; },
  });
  const session = await sellerService.verifySellerEmailService({
    email: seller.email,
    code: "123456",
  });
  assert.equal(seller.emailVerified, true);
  assert.equal(seller.emailVerificationPending, false);
  assert.ok(session.accessToken);
  assert.equal(session.admin.verificationStatus, "unverified");
});

test("wrong and expired email codes are rejected; attempts are counted", async () => {
  const seller = makeSeller({
    emailVerified: false,
    emailVerificationPending: true,
  });
  mock.method(Admin, "findOne", () => query(seller));
  const record = {
    adminId: seller._id,
    otpHash: hashSecret("123456"),
    expiresAt: new Date(Date.now() + 60 * 1000),
    attempts: 0,
    used: false,
    createdAt: new Date(),
    async save() { return this; },
  };
  mockEmailCodeStore(record);
  await assert.rejects(
    sellerService.verifySellerEmailService({ email: seller.email, code: "000000" }),
    (err) => err.statusCode === 400,
  );
  assert.equal(record.attempts, 1);
  assert.equal(seller.emailVerificationPending, true);

  record.expiresAt = new Date(Date.now() - 1000);
  await assert.rejects(
    sellerService.verifySellerEmailService({ email: seller.email, code: "123456" }),
    (err) => err.statusCode === 400,
  );
});

test("resend inside the cooldown sends nothing but answers generically", async () => {
  const seller = makeSeller({
    emailVerified: false,
    emailVerificationPending: true,
  });
  mock.method(Admin, "findOne", () => query(seller));
  mockEmailCodeStore({
    adminId: seller._id,
    otpHash: hashSecret("123456"),
    expiresAt: new Date(Date.now() + 9 * 60 * 1000),
    attempts: 0,
    used: false,
    createdAt: new Date(), // just sent
    async save() { return this; },
  });
  const sent = [];
  const result = await emailCodeService.resendSellerEmailCodeService(
    { email: seller.email },
    { sendEmail: async (mail) => sent.push(mail) },
  );
  assert.equal(sent.length, 0);
  assert.match(result.message, /verification code has been sent/);
});

test("pending email-code seller cannot log in; existing seller is not locked out", async () => {
  const pending = makeSeller({
    emailVerified: false,
    emailVerificationPending: true,
  });
  mock.method(Admin, "findOne", () => query(pending));
  mock.method(Admin, "updateOne", async () => ({}));
  mockEmailCodeStore(null);
  await assert.rejects(
    authService.loginAdminService({
      email: pending.email,
      password: "password123",
      expectedRole: "seller",
    }),
    (err) => err.statusCode === 403 && err.code === "EMAIL_NOT_VERIFIED",
  );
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

test("existing unverified seller (no pending email code) can still log in", async () => {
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

test("Google config status: missing and malformed values disable sign-in", () => {
  const saved = {
    id: process.env.GOOGLE_CLIENT_ID,
    secret: process.env.GOOGLE_CLIENT_SECRET,
    uri: process.env.GOOGLE_REDIRECT_URI,
  };
  try {
    assert.equal(googleAuth.googleConfigStatus().enabled, true);
    delete process.env.GOOGLE_CLIENT_SECRET;
    let status = googleAuth.googleConfigStatus();
    assert.equal(status.enabled, false);
    assert.deepEqual(status.missing, ["GOOGLE_CLIENT_SECRET"]);
    process.env.GOOGLE_CLIENT_SECRET = saved.secret;
    process.env.GOOGLE_REDIRECT_URI = "https://example.com/wrong/path";
    status = googleAuth.googleConfigStatus();
    assert.equal(status.enabled, false);
    assert.deepEqual(status.invalid, ["GOOGLE_REDIRECT_URI"]);
    process.env.GOOGLE_REDIRECT_URI =
      "http://evil.example.com/api/sellers/google/callback";
    assert.equal(googleAuth.googleConfigStatus().enabled, false);
    process.env.GOOGLE_CLIENT_ID = "not-a-google-client-id";
    process.env.GOOGLE_REDIRECT_URI = saved.uri;
    assert.deepEqual(googleAuth.googleConfigStatus().invalid, [
      "GOOGLE_CLIENT_ID",
    ]);
  } finally {
    process.env.GOOGLE_CLIENT_ID = saved.id;
    process.env.GOOGLE_CLIENT_SECRET = saved.secret;
    process.env.GOOGLE_REDIRECT_URI = saved.uri;
  }
});

test("Google auth URL carries PKCE S256 challenge and state", () => {
  const verifier = googleAuth.createCodeVerifier();
  const url = new URL(
    googleAuth.buildGoogleAuthUrl("state-123", googleAuth.codeChallengeFor(verifier)),
  );
  assert.equal(url.searchParams.get("state"), "state-123");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    url.searchParams.get("code_challenge"),
    crypto.createHash("sha256").update(verifier).digest("base64url"),
  );
});

test("Google handoff code exchanges once for a session, replay rejected", async () => {
  const seller = makeSeller({ authProviders: ["google"] });
  const code = googleAuth.createHandoffCode();
  await sellerService.createGoogleHandoff(
    seller,
    googleAuth.hashHandoffCode(code),
    new Date(Date.now() + googleAuth.HANDOFF_TTL_MS),
  );
  mock.method(Admin, "findOne", () => query(seller));
  const deps = {
    hashCode: googleAuth.hashHandoffCode,
    matches: googleAuth.handoffCodeMatches,
  };
  const session = await sellerService.exchangeGoogleHandoffService(code, deps);
  assert.ok(session.accessToken);
  assert.equal(session.admin.verificationStatus, "unverified");
  assert.equal(seller.googleHandoffHash, undefined);
  await assert.rejects(
    sellerService.exchangeGoogleHandoffService(code, deps),
    (err) => err.statusCode === 401,
  );
});

test("Expired Google handoff code is rejected and cleared", async () => {
  const seller = makeSeller({ authProviders: ["google"] });
  const code = googleAuth.createHandoffCode();
  await sellerService.createGoogleHandoff(
    seller,
    googleAuth.hashHandoffCode(code),
    new Date(Date.now() - 1000),
  );
  mock.method(Admin, "findOne", () => query(seller));
  await assert.rejects(
    sellerService.exchangeGoogleHandoffService(code, {
      hashCode: googleAuth.hashHandoffCode,
      matches: googleAuth.handoffCodeMatches,
    }),
    (err) => err.statusCode === 401,
  );
  assert.equal(seller.googleHandoffHash, undefined);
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

test("toPublicJSON carries verificationStatus so /me shows verified", () => {
  const doc = new Admin({
    username: "Verified Seller",
    email: "verified@test.local",
    role: "seller",
    emailVerified: true,
    verificationStatus: "verified",
    avatarUrl: "https://example.com/a.png",
    phone: "+93770000000",
    city: "Herat",
    province: "Herat",
    sellerType: "individual",
  });
  const pub = doc.toPublicJSON();
  assert.equal(pub.verificationStatus, "verified");
  assert.equal(pub.role, "seller");
  assert.equal(pub.avatarUrl, "https://example.com/a.png");
  assert.equal(pub.city, "Herat");
  assert.equal(pub.emailVerified, true);
  assert.equal(pub.password, undefined);

  // Existing seller created before the email-code flow: no pending
  // flag, so email counts as verified and login is never blocked.
  const legacy = new Admin({
    username: "Legacy Seller",
    email: "legacy@test.local",
    role: "manager",
    emailVerified: false,
    verificationStatus: "verified",
  });
  const legacyPub = legacy.toPublicJSON();
  assert.equal(legacyPub.role, "seller");
  assert.equal(legacyPub.emailVerified, true);
  assert.equal(legacyPub.verificationStatus, "verified");
});

// ─── Welcome email (once only) ─────────────────────────────────────────
const welcomeDeps = (sent) => ({
  isEmailConfigured: () => true,
  sendWelcomeEmail: async (mail) => sent.push(mail),
});
const mockWelcomeClaim = (seller) => {
  let claimed = false;
  mock.method(Admin, "findOneAndUpdate", async () => {
    if (claimed) return null;
    claimed = true;
    seller.welcomeEmailSentAt = new Date();
    return seller;
  });
};

test("new Google account sends welcome email exactly once", async () => {
  mock.method(Admin, "findOne", () => query(null));
  let createdSeller;
  mock.method(Admin, "create", async (doc) => {
    createdSeller = makeSeller({ ...doc });
    return createdSeller;
  });
  mockWelcomeClaim({ _id: "seller1" });
  const sent = [];
  const seller = await sellerService.authenticateGoogleSeller(
    { googleId: "gw1", email: "welcome@test.local", name: "Welcome User", avatarUrl: "https://lh3.googleusercontent.com/a/photo" },
    welcomeDeps(sent),
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "welcome@test.local");
  assert.equal(sent[0].name, "Welcome User");
  assert.equal(seller.avatarUrl, "https://lh3.googleusercontent.com/a/photo");
});

test("existing Google user sign-in sends no welcome email", async () => {
  const existing = makeSeller({ googleId: "gw2", authProviders: ["google"] });
  mock.method(Admin, "findOne", () => query(existing));
  let claims = 0;
  mock.method(Admin, "findOneAndUpdate", async () => { claims += 1; return existing; });
  const sent = [];
  await sellerService.authenticateGoogleSeller(
    { googleId: "gw2", email: existing.email, name: "Test Seller", avatarUrl: "" },
    welcomeDeps(sent),
  );
  assert.equal(sent.length, 0);
  assert.equal(claims, 0);
});

test("email/password welcome email only after verification, once", async () => {
  const seller = makeSeller({ emailVerified: false, emailVerificationPending: true });
  mock.method(Admin, "findOne", () => query(seller));
  mockEmailCodeStore({
    adminId: seller._id, otpHash: hashSecret("123456"),
    expiresAt: new Date(Date.now() + 60 * 1000), attempts: 0, used: false,
    createdAt: new Date(), async save() { return this; },
  });
  mockWelcomeClaim(seller);
  const sent = [];
  const session = await sellerService.verifySellerEmailService(
    { email: seller.email, code: "123456" }, welcomeDeps(sent),
  );
  assert.ok(session.accessToken);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, seller.email);
});

test("welcome email failure never blocks Google account creation", async () => {
  mock.method(Admin, "findOne", () => query(null));
  mock.method(Admin, "create", async (doc) => makeSeller({ ...doc }));
  mockWelcomeClaim({ _id: "seller1" });
  const seller = await sellerService.authenticateGoogleSeller(
    { googleId: "gw3", email: "fail@test.local", name: "Fail Safe", avatarUrl: "" },
    { isEmailConfigured: () => true, sendWelcomeEmail: async () => { throw new Error("SMTP down"); } },
  );
  assert.equal(seller.email, "fail@test.local");
});
