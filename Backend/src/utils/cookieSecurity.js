// Cookie security must not depend on NODE_ENV alone.
//
// Root cause of the 2026-12-22 Render login failure: the backend
// service ran with NODE_ENV=development, so the CSRF and refresh
// cookies were issued as SameSite=Lax without Secure. The frontend
// (safar-baed.onrender.com) and backend (safar-mrrd.onrender.com)
// are different sites, and browsers never send Lax cookies on
// cross-site POSTs — so the login request arrived with the
// X-CSRF-Token header but no csrfToken cookie, and every login
// (admin and seller) failed with 403 "Invalid CSRF token".
//
// The deployment shape is therefore detected from the request and
// configuration as well as NODE_ENV: an HTTPS FRONTEND_URL, an
// HTTPS request (direct or via X-Forwarded-Proto behind Render's
// proxy), or NODE_ENV=production all mean cross-site cookies must
// be SameSite=None + Secure. Local development over plain HTTP
// keeps SameSite=Lax so localhost login keeps working.
//
// Spoofing X-Forwarded-Proto can only make cookies stricter
// (Secure + None), never weaker, so reading it directly — even
// without TRUST_PROXY — is safe here.
export const isSecureCookieContext = (req) => {
  if (process.env.NODE_ENV === "production") return true;
  if ((process.env.FRONTEND_URL || "").startsWith("https://")) return true;
  if (req?.secure) return true;
  if (req?.protocol === "https") return true;
  const forwardedProto = req?.headers?.["x-forwarded-proto"];
  const firstProto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : String(forwardedProto || "").split(",")[0];
  return firstProto.trim().toLowerCase() === "https";
};

// Options for cookies that must travel on cross-site requests
// (CSRF token cookie, refresh-token cookies): SameSite=None +
// Secure in any HTTPS/production deployment, Lax locally.
export const crossSiteCookieOptions = (req, base = {}) =>
  isSecureCookieContext(req)
    ? { ...base, secure: true, sameSite: "None" }
    : { ...base, secure: false, sameSite: "Lax" };
