import crypto from "crypto";
import { ApiError } from "../utils/apiHelpers.js";

// Real Google OAuth 2.0   server-side authorization-code flow.
// 1. GET /api/sellers/google/start  -> 302 to accounts.google.com with a
//    random `state` (also stored hashed in an httpOnly cookie).
// 2. Google redirects back to GET /api/sellers/google/callback?code&state.
// 3. The code is exchanged at oauth2.googleapis.com/token with the client
//    secret (server-only), and the returned ID token is verified here:
//    RS256 signature against Google's JWKS, issuer, audience, expiry and
//    email_verified. No simulation, no client-side trust.
//
// Required env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
// GOOGLE_REDIRECT_URI (exact callback URL registered in Google Cloud).
// Without them   or with malformed values   the feature reports itself
// disabled; the button stays visible and explains on click.
//
// Session handoff: the callback does NOT rely on the refresh cookie
// alone. Frontend and backend live on different hosts in production,
// so that cookie is third-party and strict browsers block it, which
// would bounce the seller back to sign-in. Instead the callback
// redirects to the SPA with a short-lived single-use code; the SPA
// exchanges it over XHR (same mechanism as email login) and receives
// the access token in the response body.

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];

export const googleConfig = () => ({
  clientId: process.env.GOOGLE_CLIENT_ID?.trim() || "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || "",
  redirectUri: process.env.GOOGLE_REDIRECT_URI?.trim() || "",
});

// Strict shape checks so a typo'd value reports "not configured"
// (clear message + startup warning naming the variable) instead of
// sending the seller to a Google error page (redirect_uri_mismatch).
const isValidClientId = (value) =>
  /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);

const isValidRedirectUri = (value) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const isLocalhost = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !(isLocalhost && url.protocol === "http:")) {
    return false;
  }
  return (
    url.pathname === "/api/sellers/google/callback" && !url.search && !url.hash
  );
};

export const googleConfigStatus = () => {
  const { clientId, clientSecret, redirectUri } = googleConfig();
  const missing = [];
  const invalid = [];
  if (!clientId) missing.push("GOOGLE_CLIENT_ID");
  else if (!isValidClientId(clientId)) invalid.push("GOOGLE_CLIENT_ID");
  if (!clientSecret) missing.push("GOOGLE_CLIENT_SECRET");
  else if (clientSecret.length < 10 || /\s/.test(clientSecret)) {
    invalid.push("GOOGLE_CLIENT_SECRET");
  }
  if (!redirectUri) missing.push("GOOGLE_REDIRECT_URI");
  else if (!isValidRedirectUri(redirectUri))
    invalid.push("GOOGLE_REDIRECT_URI");
  return {
    enabled: missing.length === 0 && invalid.length === 0,
    missing,
    invalid,
  };
};

export const isGoogleAuthConfigured = () => googleConfigStatus().enabled;

export const buildGoogleAuthUrl = (state, codeChallenge) => {
  const { clientId, redirectUri } = googleConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
};

// PKCE (RFC 7636) on top of the confidential-client secret: even if an
// authorization code leaks, it cannot be exchanged without the verifier
// held in the httpOnly cookie set by /google/start.
export const createCodeVerifier = () =>
  crypto.randomBytes(32).toString("base64url");

export const codeChallengeFor = (verifier) =>
  crypto.createHash("sha256").update(String(verifier)).digest("base64url");

export const createOAuthState = () => crypto.randomBytes(32).toString("hex");

export const hashOAuthState = (state) =>
  crypto.createHash("sha256").update(String(state)).digest("hex");

export const oauthStateMatches = (state, cookieHash) => {
  if (!state || !cookieHash) return false;
  const a = Buffer.from(hashOAuthState(state));
  const b = Buffer.from(String(cookieHash));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const exchangeGoogleCode = async (
  code,
  codeVerifier,
  fetchImpl = fetch,
) => {
  const { clientId, clientSecret, redirectUri } = googleConfig();
  const response = await fetchImpl(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }).toString(),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.id_token) {
    throw new ApiError(401, "Google sign-in failed. Please try again.");
  }
  return data.id_token;
};

let jwksCache = { keys: null, fetchedAt: 0 };
const JWKS_TTL_MS = 60 * 60 * 1000;

const fetchGoogleJwks = async (fetchImpl) => {
  if (jwksCache.keys && Date.now() - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const response = await fetchImpl(GOOGLE_JWKS_URL);
  if (!response.ok) {
    throw new ApiError(401, "Google sign-in failed. Please try again.");
  }
  const data = await response.json();
  jwksCache = { keys: data.keys || [], fetchedAt: Date.now() };
  return jwksCache.keys;
};

const base64UrlToBuffer = (value) =>
  Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");

// Verifies a Google ID token and returns its claims. `fetchImpl` is
// injectable so unit tests can supply a local JWKS without network.
export const verifyGoogleIdToken = async (idToken, fetchImpl = fetch) => {
  const fail = () => {
    throw new ApiError(401, "Google sign-in failed. Please try again.");
  };
  if (typeof idToken !== "string") fail();
  const parts = idToken.split(".");
  if (parts.length !== 3) fail();
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlToBuffer(parts[0]).toString("utf8"));
    payload = JSON.parse(base64UrlToBuffer(parts[1]).toString("utf8"));
  } catch {
    fail();
  }
  if (header.alg !== "RS256" || !header.kid) fail();

  const keys = await fetchGoogleJwks(fetchImpl);
  const jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
  if (!jwk) fail();

  let signatureValid = false;
  try {
    const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
    signatureValid = crypto.verify(
      "RSA-SHA256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      base64UrlToBuffer(parts[2]),
    );
  } catch {
    fail();
  }
  if (!signatureValid) fail();

  const { clientId } = googleConfig();
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!GOOGLE_ISSUERS.includes(payload.iss)) fail();
  if (payload.aud !== clientId) fail();
  if (!payload.exp || payload.exp <= nowSeconds) fail();
  if (!payload.sub || !payload.email) fail();
  if (payload.email_verified !== true && payload.email_verified !== "true") {
    throw new ApiError(
      401,
      "Your Google email is not verified. Please verify it with Google and try again.",
    );
  }
  return {
    googleId: String(payload.sub),
    email: String(payload.email).trim().toLowerCase(),
    name: typeof payload.name === "string" ? payload.name.trim() : "",
    avatarUrl: typeof payload.picture === "string" ? payload.picture : "",
  };
};

// ─── One-time session handoff code ─────────────────────────────────────
// 256-bit random code, only its SHA-256 hash is stored (on the seller
// record, 2-minute expiry, cleared on first use). See header comment.
export const HANDOFF_TTL_MS = 2 * 60 * 1000;

export const createHandoffCode = () => crypto.randomBytes(32).toString("hex");

export const hashHandoffCode = (code) =>
  crypto.createHash("sha256").update(String(code)).digest("hex");

export const handoffCodeMatches = (code, storedHash) => {
  if (!code || !storedHash) return false;
  const a = Buffer.from(hashHandoffCode(code));
  const b = Buffer.from(String(storedHash));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
