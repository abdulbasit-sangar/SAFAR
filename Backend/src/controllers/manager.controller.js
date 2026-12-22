// Legacy aliases — managers are sellers now (see seller.controller.js).
export {
  registerSeller as registerManager,
  loginSeller as loginManager,
  refreshSellerToken as refreshManagerToken,
  logoutSeller as logoutManager,
  getSellerMe as getManagerMe,
  forgotSellerPassword as forgotManagerPassword,
  resendSellerOtp as resendManagerResetOtp,
  verifySellerResetOtp as verifyManagerResetOtp,
  resetSellerPassword as resetManagerPassword,
  getAllSellers as getAllManagers,
  getSellerById as getManagerById,
  activateSeller as activateManager,
  deactivateSeller as deactivateManager,
  deleteSeller as deleteManager,
} from "./seller.controller.js";
