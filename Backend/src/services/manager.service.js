// Legacy aliases — managers are sellers now (see seller.service.js).
export {
  registerSellerService as registerManagerService,
  listSellersService as getAllManagersService,
  getSellerByIdService as getManagerByIdService,
  deleteSellerService as deleteManagerService,
} from "./seller.service.js";
