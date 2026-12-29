// USA Auction Cars   thin controllers (asyncHandler + ApiResponse, same
// style as car.controller.js). All rules live in auction.service.js.
import { asyncHandler, ApiResponse } from "../utils/apiHelpers.js";
import {
  listPublicAuctionVehiclesService,
  getPublicAuctionVehicleService,
  listAdminAuctionVehiclesService,
  getAdminAuctionVehicleService,
  createAuctionVehicleService,
  updateAuctionVehicleService,
  setAuctionPublicationService,
  deleteAuctionVehicleService,
  addAuctionImagesService,
  replaceAuctionImagesService,
  removeAuctionImageService,
  reorderAuctionImagesService,
  uploadAuctionImages,
  createAuctionRequestService,
  listAuctionRequestsService,
  getAuctionRequestService,
  updateAuctionRequestStatusService,
  createQuotationService,
  listQuotationsService,
  sendQuotationService,
  approveQuotationService,
  rejectQuotationService,
  createBidRecordService,
  listBidRecordsService,
  createShipmentService,
  updateShipmentService,
  getShipmentByRequestService,
} from "../services/auction.service.js";

// ─── Public ──────────────────────────────────────────────────────────────────
export const listAuctionVehicles = asyncHandler(async (req, res) => {
  const result = await listPublicAuctionVehiclesService(req.query);
  return res
    .status(200)
    .json(
      new ApiResponse(200, result, "Auction vehicles retrieved successfully"),
    );
});

export const getAuctionVehicle = asyncHandler(async (req, res) => {
  const result = await getPublicAuctionVehicleService(req.params.slugOrId);
  return res
    .status(200)
    .json(
      new ApiResponse(200, result, "Auction vehicle retrieved successfully"),
    );
});

export const createAuctionRequest = asyncHandler(async (req, res) => {
  const { request, replay } = await createAuctionRequestService(
    req.params.id,
    req.body,
    req.get("Idempotency-Key") || null,
  );
  return res
    .status(replay ? 200 : 201)
    .json(
      new ApiResponse(
        replay ? 200 : 201,
        { request, replay },
        replay ? "Request already received" : "Request submitted successfully",
      ),
    );
});

// ─── Admin: vehicles ─────────────────────────────────────────────────────────
export const listAdminAuctionVehicles = asyncHandler(async (req, res) => {
  const result = await listAdminAuctionVehiclesService(req.query, req.admin);
  return res
    .status(200)
    .json(
      new ApiResponse(200, result, "Auction vehicles retrieved successfully"),
    );
});

export const getAdminAuctionVehicle = asyncHandler(async (req, res) => {
  const vehicle = await getAdminAuctionVehicleService(req.params.id, req.admin);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { vehicle },
        "Auction vehicle retrieved successfully",
      ),
    );
});

export const createAuctionVehicle = asyncHandler(async (req, res) => {
  const vehicle = await createAuctionVehicleService(
    req.body,
    req.files || [],
    req.admin,
  );
  return res
    .status(201)
    .json(
      new ApiResponse(201, { vehicle }, "Auction vehicle created successfully"),
    );
});

export const updateAuctionVehicle = asyncHandler(async (req, res) => {
  const vehicle = await updateAuctionVehicleService(
    req.params.id,
    req.body,
    req.admin,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, { vehicle }, "Auction vehicle updated successfully"),
    );
});

export const setAuctionPublication = asyncHandler(async (req, res) => {
  const vehicle = await setAuctionPublicationService(
    req.params.id,
    req.body.publicationStatus,
    req.admin,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { vehicle },
        "Publication status updated successfully",
      ),
    );
});

export const deleteAuctionVehicle = asyncHandler(async (req, res) => {
  const result = await deleteAuctionVehicleService(req.params.id, req.admin);
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Auction vehicle deleted successfully"));
});

export const addAuctionImages = asyncHandler(async (req, res) => {
  const images = await uploadAuctionImages(req.files || []);
  const vehicle = await addAuctionImagesService(
    req.params.id,
    images,
    req.admin,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { vehicle }, "Images added successfully"));
});

export const replaceAuctionImages = asyncHandler(async (req, res) => {
  const images = await uploadAuctionImages(req.files || []);
  const vehicle = await replaceAuctionImagesService(
    req.params.id,
    images,
    req.admin,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { vehicle }, "Images replaced successfully"));
});

export const removeAuctionImage = asyncHandler(async (req, res) => {
  const vehicle = await removeAuctionImageService(
    req.params.id,
    req.body.public_id,
    req.admin,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { vehicle }, "Image removed successfully"));
});

export const reorderAuctionImages = asyncHandler(async (req, res) => {
  const vehicle = await reorderAuctionImagesService(
    req.params.id,
    req.body.order,
    req.admin,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { vehicle }, "Images reordered successfully"));
});

// ─── Admin: requests ─────────────────────────────────────────────────────────
export const listAuctionRequests = asyncHandler(async (req, res) => {
  const result = await listAuctionRequestsService(req.query, req.admin);
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Requests retrieved successfully"));
});

export const getAuctionRequest = asyncHandler(async (req, res) => {
  const request = await getAuctionRequestService(req.params.id, req.admin);
  return res
    .status(200)
    .json(new ApiResponse(200, { request }, "Request retrieved successfully"));
});

export const updateAuctionRequestStatus = asyncHandler(async (req, res) => {
  const request = await updateAuctionRequestStatusService(
    req.params.id,
    req.body.status,
    req.body.note,
    req.admin,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, { request }, "Request status updated successfully"),
    );
});

// ─── Admin: quotations ───────────────────────────────────────────────────────
export const createQuotation = asyncHandler(async (req, res) => {
  const quotation = await createQuotationService(
    req.params.id,
    req.body,
    req.admin,
  );
  return res
    .status(201)
    .json(
      new ApiResponse(201, { quotation }, "Quotation created successfully"),
    );
});

export const listQuotations = asyncHandler(async (req, res) => {
  const quotations = await listQuotationsService(req.params.id, req.admin);
  return res
    .status(200)
    .json(
      new ApiResponse(200, { quotations }, "Quotations retrieved successfully"),
    );
});

export const sendQuotation = asyncHandler(async (req, res) => {
  const quotation = await sendQuotationService(req.params.id, req.admin);
  return res
    .status(200)
    .json(new ApiResponse(200, { quotation }, "Quotation sent successfully"));
});

export const approveQuotation = asyncHandler(async (req, res) => {
  const quotation = await approveQuotationService(
    req.params.id,
    req.body.byCustomerName,
    req.admin,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, { quotation }, "Quotation approved successfully"),
    );
});

export const rejectQuotation = asyncHandler(async (req, res) => {
  const quotation = await rejectQuotationService(
    req.params.id,
    req.body.byCustomerName,
    req.admin,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, { quotation }, "Quotation rejected successfully"),
    );
});

// ─── Admin: bids ─────────────────────────────────────────────────────────────
export const createBidRecord = asyncHandler(async (req, res) => {
  const bid = await createBidRecordService(req.params.id, req.body, req.admin);
  return res
    .status(201)
    .json(new ApiResponse(201, { bid }, "Bid recorded successfully"));
});

export const listBidRecords = asyncHandler(async (req, res) => {
  const bids = await listBidRecordsService(req.params.id, req.admin);
  return res
    .status(200)
    .json(new ApiResponse(200, { bids }, "Bids retrieved successfully"));
});

// ─── Admin: shipments ────────────────────────────────────────────────────────
export const createShipment = asyncHandler(async (req, res) => {
  const shipment = await createShipmentService(
    req.params.id,
    req.body,
    req.admin,
  );
  return res
    .status(201)
    .json(new ApiResponse(201, { shipment }, "Shipment created successfully"));
});

export const updateShipment = asyncHandler(async (req, res) => {
  const shipment = await updateShipmentService(
    req.params.id,
    req.body,
    req.admin,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { shipment }, "Shipment updated successfully"));
});

export const getShipmentByRequest = asyncHandler(async (req, res) => {
  const shipment = await getShipmentByRequestService(req.params.id, req.admin);
  return res
    .status(200)
    .json(
      new ApiResponse(200, { shipment }, "Shipment retrieved successfully"),
    );
});
