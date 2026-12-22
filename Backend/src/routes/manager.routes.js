// Legacy alias: managers are sellers now. The old /api/managers mount
// serves the exact same seller router so old bookmarks/clients keep
// working; new code must use /api/sellers.
export { default } from "./seller.routes.js";
