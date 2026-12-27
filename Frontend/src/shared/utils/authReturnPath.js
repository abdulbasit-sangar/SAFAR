// Validate a post-sign-in return path. Only internal seller-area
// paths are accepted, so a crafted link can never bounce a freshly
// signed-in seller to an external site (open redirect) or back into
// an auth screen (redirect loop). Returns null when unsafe; callers
// fall back to /seller/dashboard.
const BLOCKED_PATHS = new Set([
  "/seller/login",
  "/seller/register",
  "/seller/forgot-password",
  "/seller/google/complete",
]);

export const safeSellerReturnPath = (value) => {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /%2f|%5c/i.test(candidate) ||
    [...candidate].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)
  ) {
    return null;
  }

  let url;
  try {
    url = new URL(candidate, "https://safar.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "https://safar.invalid") return null;

  const { pathname } = url;
  if (BLOCKED_PATHS.has(pathname)) return null;
  if (pathname === "/seller") return "/seller/dashboard";
  if (!pathname.startsWith("/seller/")) return null;

  return `${pathname}${url.search}`;
};
