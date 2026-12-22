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

// ─── Signed CSRF tokens ─────────────────────────────────────────────
// Split-host production (frontend and API on different sites) makes
// the CSRF cookie a THIRD-PARTY cookie. Even with SameSite=None +
// Secure, browsers may refuse to store/send it (Safari ITP, Chrome
// incognito, Brave, strict tracking protection — very common on
// phones). Classic double-submit then fails every login with
// "Invalid CSRF token" no matter how correct the cookie attributes
// are, because the cookie simply never arrives.
//
// Fix: tokens issued by GET /api/admin/csrf are HMAC-signed and
// expire. A cross-site attacker cannot read the token (CORS blocks
// reading the response) and cannot forge the signature, so a valid
// signed header token proves the request came from our own frontend
// JS — the same guarantee double-submit gives, without depending on
// third-party cookie storage. The cookie is still set and the old
// header==cookie check still passes as a fallback (local dev,
// older clients).
let processSecret = null;
const csrfSecret = () => {
  const fromEnv =
    process.env.CSRF_SECRET || process.env.ACCESS_TOKEN_SECRET;
  if (fromEnv) return fromEnv;
  // ACCESS_TOKEN_SECRET is required (>=32 chars) by server.js in
  // every real deployment. This per-process fallback only covers
  // unit tests / bare local runs; tokens then die on restart and
  // the frontend refetches on 403.
  if (!processSecret) processSecret = crypto.randomBytes(32).toString("hex");
  return processSecret;
};

const sign = (payload) =>
  crypto
    .createHmac("sha256", csrfSecret())
    .update(payload)
    .digest("base64url");

export const issueCsrfToken = () => {
  const expires = Date.now() + CSRF_MAX_AGE;
  const nonce = crypto.randomBytes(16).toString("base64url");
  const payload = `v1.${expires}.${nonce}`;
  return `${payload}.${sign(payload)}`;
};

export const isValidSignedCsrfToken = (token) => {
  if (typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  const expires = Number(parts[1]);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const payload = parts.slice(0, 3).join(".");
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(parts[3]);
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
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
  const unsafeMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);

  // Reuse the cookie token only while it is a valid signed token.
  // Legacy unsigned cookies (pre-fix) are upgraded to a signed
  // token on the next safe request; unsafe requests never rotate
  // the token mid-flight (the header was minted from the old one,
  // and the signed/double-submit checks below decide).
  let cookieToken = existingCookieToken;
  if (!unsafeMethod) {
    if (isValidSignedCsrfToken(existingCookieToken)) {
      // Re-issue the SAME token with current cookie attributes so a
      // browser holding old Lax attributes upgrades to None+Secure.
      res.cookie(CSRF_COOKIE, cookieToken, csrfCookieOptionsFor(req));
    } else {
      cookieToken = issueCsrfToken();
      res.cookie(CSRF_COOKIE, cookieToken, csrfCookieOptionsFor(req));
    }
  }
  // Exposed for GET /api/admin/csrf: on split-host deployments (Render
  // frontend + backend on different hosts) the frontend cannot read
  // this cookie, so it reads the token from the response body instead.
  req.csrfToken = cookieToken;

  if (!unsafeMethod) return next();

  const headerToken = req.headers[CSRF_HEADER];
  const ok =
    isValidSignedCsrfToken(headerToken) ||
    csrfTokensMatch(headerToken, cookieToken);
  if (!ok) {
    return next(new ApiError(403, "Invalid CSRF token"));
  }

  next();
};

export const getCsrfCookieName = () => CSRF_COOKIE;
