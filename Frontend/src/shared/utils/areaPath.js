// URL prefix for the logged-in role's protected area:
//   "/admin"   -> main admin (superadmin), login at /admin/login
//   "/seller"  -> seller,                login at /seller/login
//
// Every link / navigate() inside the protected area MUST go through this
// helper instead of hardcoding "/admin/...". A hardcoded "/admin/..." link
// clicked by a seller sends them to the superadmin-only area, whose guard
// bounces them straight back to /seller/dashboard — so the click appears
// to "do nothing" and the dashboard just stays on screen.
export const areaPrefixForRole = (role) =>
  role === "seller" || role === "manager" ? "/seller" : "/admin";

export const areaPath = (role, path) =>
  `${areaPrefixForRole(role)}${path}`;
