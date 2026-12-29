// Pure (no i18n import) so it can be unit-tested in plain Node and scanned
// against the backend's messages. apiMessages.js uses it to translate.

export const EXACT = {
  "Invalid X-Device-Id header": "device",
  "Missing X-Device-Id header": "device",
  "Invalid or expired password reset request": "resetInvalid",
  "Invalid or expired verification code": "codeInvalid",
  "New password must be different from the current password": "passwordSame",
  "Search keyword is required": "keywordRequired",
  "This email is already verified. Please log in.": "alreadyVerified",
  "Too many attempts. Please request a new code.": "tooManyAttempts",
  "Validation failed": "validationFailed",
  "Access token has expired   please refresh": "sessionExpired",
  "Access token has expired": "sessionExpired",
  "Access token is missing": "sessionExpired",
  "Invalid access token": "sessionExpired",
  "Authentication required": "sessionExpired",
  "Invalid or expired refresh token": "sessionExpired",
  "Refresh token has been revoked": "sessionExpired",
  "Refresh token is missing": "sessionExpired",
  "Admin account not found": "sessionExpired",
  "Current password is incorrect": "currentPasswordWrong",
  "Invalid email or password": "invalidCredentials",
  "Admin account has been deactivated": "accountDeactivated",
  "This admin account has been deactivated": "accountDeactivated",
  "Admin already exists. Registration is disabled.": "registrationDisabled",
  "Invalid CSRF token": "csrf",
  "Invalid admin setup token": "setupTokenInvalid",
  "Please verify your email before logging in": "verifyEmailFirst",
  "You do not have permission to perform this action": "forbidden",
  "Admin not found": "adminNotFound",
  "Car not found": "carNotFound",
  "Listing creation was not found": "listingRequestNotFound",
  "An account with this email already exists": "emailExists",
  "Listing changed while publishing. Please try again.": "listingChanged",
  "The idempotent listing result is unavailable": "listingResultUnavailable",
  "This Idempotency-Key was used for different data": "idempotencyMismatch",
  "This listing creation is already in progress": "listingInProgress",
  "ImageKit returned an incomplete upload result": "uploadIncomplete",
  "Could not reserve listing creation": "reserveFailed",
  "ImageKit upload timed out": "uploadTimeout",
  "Admin setup is disabled until ADMIN_SETUP_TOKEN is configured":
    "setupDisabled",
  "Image deletion is pending because ImageKit did not confirm cleanup":
    "imageDeletePending",
  "Listing deletion is pending because ImageKit cleanup did not complete":
    "listingDeletePending",
  "Reorder list must contain exactly the car's existing images":
    "reorderInvalid",
  "A valid Idempotency-Key is required to create a listing":
    "idempotencyKeyRequired",
  // Raised client-side by services/cars/carsApi.js (waitForCreationStatus)
  "Listing creation is taking longer than expected. Check Manage Listings before trying again.":
    "creationSlow",
  // Messages introduced by the security/session/seller-scope fixes.
  "Route not found": "routeNotFound",
  "Admin email has not been verified": "emailNotVerified",
  "Access token has been revoked": "sessionExpired",
  "An account with this information already exists": "accountExists",
  "Total upload size exceeds 100 MB": "uploadTotalTooLarge",
  "Admin setup token is misconfigured": "setupMisconfigured",
  "Please verify your email before logging in.": "verifyEmailFirst",
  "Refresh token is not valid for this session": "refreshSessionMismatch",
  "You can only manage your own listings": "ownListingsOnly",
  "Registration could not be completed with these details":
    "registrationFailed",
  "Seller not found": "sellerNotFound",
  "Your seller account is not verified yet. Complete your seller profile to get verified and start publishing vehicles.":
    "sellerNotVerified",
  "Google sign-in failed. Please try again.": "googleFailed",
  "Google sign-in is not configured yet. Please use email and password.":
    "googleNotConfigured",
  "Your Google email is not verified. Please verify it with Google and try again.":
    "googleEmailUnverified",
  "This email belongs to an admin account. Please use the admin sign-in.":
    "googleAdminEmail",
  "This email is already linked to a different Google account.":
    "googleAlreadyLinked",
  "Your seller account is already verified.": "alreadyVerifiedSeller",
  "Your verification is already pending review.": "verificationPending",
  "A reason is required when rejecting or requesting more information.":
    "reasonRequired",
  "A reason is required when rejecting a listing.": "reasonRequired",
  "Invalid verification decision": "invalidDecision",
  "Invalid listing review decision": "invalidDecision",
  "Document not found": "documentNotFound",
  "Invalid document type. Only PDF, JPEG, PNG and WEBP documents are allowed.":
    "invalidDocumentType",
  "Document too large. Maximum size is 5MB per document.": "documentTooLarge",
  "Too many documents. Maximum is 3 documents.": "tooManyDocuments",
  "The document upload was not in the expected format.": "documentUploadFormat",
  "This account uses Google sign-in and has no password yet.":
    "googleOnlyNoPassword",
  "This account already has a password. Use change password instead.":
    "alreadyHasPassword",
  "Too many seller registration requests. Please try again later.":
    "sellerRegistrationRate",
  "Your account has been deactivated. Please contact the main admin.":
    "accountDeactivated",
  "Email verification is not available right now. Please try again later or contact support.":
    "emailCodeUnavailable",
  "If this email needs verification, a verification code has been sent.":
    "emailCodeSent",
  "Please wait before requesting another code.": "emailCodeResendWait",
};

// [regex, key, params-from-match]
export const PATTERNS = [
  [
    /^Upload at least (\d+) images to publish this listing\.$/,
    "imageMin",
    (m) => ({ count: Number(m[1]) }),
  ],
  [
    /^A car can have a maximum of (\d+) images$/,
    "imageMax",
    (m) => ({ count: Number(m[1]) }),
  ],
  [
    /^Provide between 1 and (\d+) images$/,
    "imageRange",
    (m) => ({ max: Number(m[1]) }),
  ],
  [
    /^This listing has (\d+) valid images?; (\d+) more (?:is|are) required \(minimum (\d+)\)\.$/,
    "imageMinDetail",
    (m) => ({ count: Number(m[1]), missing: Number(m[2]), min: Number(m[3]) }),
  ],
  [
    /^This listing already has (\d+) images? and you tried to add (\d+); only (\d+) more can be added\.$/,
    "imageMaxDetail",
    (m) => ({
      current: Number(m[1]),
      adding: Number(m[2]),
      room: Number(m[3]),
    }),
  ],
  [
    /^Too many files\. Maximum is (\d+) images per car\.$/,
    "tooManyFiles",
    (m) => ({ count: Number(m[1]) }),
  ],
  [
    /^File too large\. Maximum size is (\d+)MB per image\.$/,
    "fileTooLarge",
    (m) => ({ size: Number(m[1]) }),
  ],
  [/^Invalid file type: /, "invalidFileType", () => ({})],
  [/^Unexpected field: /, "unexpectedField", () => ({})],
  [/^Invalid [^:]+: /, "invalidId", () => ({})],
  [/^Invalid value for field: /, "invalidValue", () => ({})],
  [
    /^(.+) '(.+)' already exists$/,
    "duplicateField",
    (m) => ({ field: m[1], value: m[2] }),
  ],
  // Bare form from error.middleware.js duplicate-key handler (`${field} already exists`).
  [/^(.+) already exists$/, "duplicateFieldBare", (m) => ({ field: m[1] })],
  // From auth.service.js separate-login guard (`This login is for ${area} only. Please use ${other}.`).
  // Shown as one fully-translated generic sentence; the page already links the other login.
  [
    /^This login is for .+ only\. Please use .+\.$/,
    "wrongLoginArea",
    () => ({}),
  ],
  [/^Route not found: /, "routeNotFound", () => ({})],
  [/^Too many requests/i, "rateLimited", () => ({})],
  // The backend sends this as one long sentence; match on its opening.
  [/^We lost the connection to the database/, "dbConnection", () => ({})],
];

export const getApiMessageKey = (message) => {
  if (typeof message !== "string") return null;
  if (EXACT[message]) return EXACT[message];
  const hit = PATTERNS.find(([re]) => re.test(message));
  return hit ? hit[1] : null;
};

export const KNOWN_EXACT_MESSAGES = Object.keys(EXACT);
