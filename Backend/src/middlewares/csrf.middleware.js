import crypto from "crypto";
import { ApiError } from "../utils/apiHelpers.js";
import { crossSiteCookieOptions } from "../utils/cookieSecurity.js";

const CSRF_COOKIE = "csrfToken";
const CSRF_HEADER = "x-csrf-token";
const CSRF_MAX_AGE = 2 * 60 * 60 * 1000;

// SameSite=None + Secure whenever this is an HTTPS deployment
// (production, HTTPS FRONTEND_URL, or HTTPS request), Lax only for
// plain-HTTP local development. See utils/cookieSecurity.js for
// why NODE_ENV alone must not decide this: on split-host Render
// deployments a Lax cookie is never sent on the cross-site login
// POST and every login fails CSRF verification.
const csrfCookieOptionsFor = (req) =>
  crossSiteCookieOptions(req, {
    httpOnly: false, // Frontend JS must read it to send the header; keep SameSite + CORS as the real boundary.
    maxAge: CSRF_MAX_AGE,
    path: "/",
  });

const issueCsrfCookie = (req, res) => {
  const token = crypto.randomBytes(32).toString("hex");
  res.cookie(CSRF_COOKIE, token, csrfCookieOptionsFor(req));
  return token;
};

const ANONYMOUS_FAVORITES_MUTATION = /^\/api\/favorites\/[^/]+\/?$/;

// Guest USA-auction requests (POST /api/auctions/:id/requests) are
// anonymous by design — no account exists — so they are exempt exactly
// like anonymous favorites. Nothing else under /api/auctions is exempt:
// every admin mutation still needs the CSRF header.
const ANONYMOUS_AUCTION_REQUEST = /^\/api\/auctions\/[^/]+\/requests\/?$/;

const isAnonymousFavoritesMutation = (req) =>
  (req.method === "POST" || req.method === "DELETE") &&
  ANONYMOUS_FAVORITES_MUTATION.test(req.path);

const isAnonymousAuctionRequest = (req) =>
  req.method === "POST" && ANONYMOUS_AUCTION_REQUEST.test(req.path);

// SECURITY FIX: Compare SHA-256 hashes of both tokens, not the raw
// strings. This makes buffers always equal length, so timingSafeEqual
// cannot throw on multibyte or mismatched-length input, and it does
// not leak length via a pre-check.
const csrfTokensMatch = (headerToken, cookieToken) => {
  if (typeof headerToken !== "string" || typeof cookieToken !== "string") {
    return false;
  }
  const a = crypto.createHash("sha256").update(headerToken).digest();
  const b = crypto.createHash("sha256").update(cookieToken).digest();
  return crypto.timingSafeEqual(a, b);
};

export const csrfProtection = (req, res, next) => {
  if (req.method === "OPTIONS") return next();
  if (isAnonymousFavoritesMutation(req)) return next();
  if (isAnonymousAuctionRequest(req)) return next();

  const existingCookieToken = req.cookies?.[CSRF_COOKIE];
  const cookieToken = existingCookieToken || issueCsrfCookie(req, res);
  if (existingCookieToken && !["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    // Re-issue the SAME token with current cookie attributes. A
    // browser holding the old SameSite=Lax cookie (issued before
    // this fix) would otherwise keep withholding it on cross-site
    // POSTs until it expired; this upgrades it to None+Secure on
    // the next page load without rotating the token.
    res.cookie(CSRF_COOKIE, cookieToken, csrfCookieOptionsFor(req));
  }
  // Exposed for GET /api/admin/csrf: on split-host deployments (Render
  // frontend + backend on different hosts) the frontend cannot read
  // this cookie, so it reads the token from the response body instead.
  req.csrfToken = cookieToken;
  const unsafeMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);

  if (!unsafeMethod) return next();

  const headerToken = req.headers[CSRF_HEADER];
  if (!csrfTokensMatch(headerToken, cookieToken)) {
    return next(new ApiError(403, "Invalid CSRF token"));
  }

  next();
};

export const getCsrfCookieName = () => CSRF_COOKIE;
