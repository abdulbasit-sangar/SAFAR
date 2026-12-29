import axios from "axios";
import { apiClient, BASE_URL, UPLOAD_TIMEOUT_MS } from "../api/client.js";
import { cached, cacheKey, invalidateCache } from "../api/cache.js";

// USA Auction Cars API. Public list/detail are cached like the car
// catalog (30s); admin calls are never cached. The guest request POST
// goes through a plain axios instance with NO auth/CSRF   the backend
// exempts POST /api/auctions/:id/requests from CSRF exactly like
// anonymous favorites (see csrf.middleware.js and client.js), so the
// session client's CSRF handshake must not run for it.
const guestClient = axios.create({ baseURL: BASE_URL, timeout: 15000 });

// GET /api/auctions   public, published vehicles only
export const fetchAuctionVehicles = async (params = {}) => {
  return cached(cacheKey("auctions", params), async () => {
    const { data } = await apiClient.get("/auctions", { params });
    return data.data; // { vehicles, pagination }
  });
};

// GET /api/auctions/:slugOrId   public detail + latest sent/approved estimate
export const fetchAuctionVehicle = async (slugOrId) => {
  return cached(cacheKey("auction", { id: slugOrId }), async () => {
    const { data } = await apiClient.get(
      `/auctions/${encodeURIComponent(slugOrId)}`,
    );
    return data.data; // { vehicle, estimate }
  });
};

// POST /api/auctions/:id/requests   guest, no account. Idempotency-Key
// makes a retried submit return the existing request instead of a duplicate.
export const submitAuctionRequest = async (id, payload, idempotencyKey) => {
  const { data } = await guestClient.post(`/auctions/${id}/requests`, payload, {
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
  });
  return data.data; // { request, replay }
};

// ─── Admin ───────────────────────────────────────────────────────────────────
export const fetchAdminAuctionVehicles = async (params = {}) => {
  const { data } = await apiClient.get("/auctions/admin", { params });
  return data.data; // { vehicles, pagination }
};

export const fetchAdminAuctionVehicle = async (id) => {
  const { data } = await apiClient.get(`/auctions/admin/${id}`);
  return data.data.vehicle;
};

export const createAuctionVehicle = async (fields, imageFiles = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (key === "location") {
      formData.append("location", JSON.stringify(value || {}));
      return;
    }
    if (value !== undefined && value !== null && value !== "") {
      formData.append(key, value);
    }
  });
  imageFiles.forEach((file) => formData.append("images", file));
  const { data } = await apiClient.post("/auctions", formData, {
    timeout: UPLOAD_TIMEOUT_MS,
  });
  invalidateCache();
  return data.data.vehicle;
};

export const updateAuctionVehicle = async (id, changes) => {
  const { data } = await apiClient.patch(`/auctions/${id}`, changes);
  invalidateCache();
  return data.data.vehicle;
};

export const publishAuctionVehicle = async (id) => {
  const { data } = await apiClient.post(`/auctions/admin/${id}/publish`);
  invalidateCache();
  return data.data.vehicle;
};

export const hideAuctionVehicle = async (id) => {
  const { data } = await apiClient.post(`/auctions/admin/${id}/hide`);
  invalidateCache();
  return data.data.vehicle;
};

export const archiveAuctionVehicle = async (id) => {
  const { data } = await apiClient.post(`/auctions/admin/${id}/archive`);
  invalidateCache();
  return data.data.vehicle;
};

export const deleteAuctionVehicle = async (id) => {
  const { data } = await apiClient.delete(`/auctions/${id}`);
  invalidateCache();
  return data.message;
};

export const addAuctionImages = async (id, imageFiles = []) => {
  const formData = new FormData();
  imageFiles.forEach((file) => formData.append("images", file));
  const { data } = await apiClient.patch(
    `/auctions/admin/${id}/images`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: UPLOAD_TIMEOUT_MS,
    },
  );
  invalidateCache();
  return data.data.vehicle;
};

export const replaceAuctionImages = async (id, imageFiles = []) => {
  const formData = new FormData();
  imageFiles.forEach((file) => formData.append("images", file));
  const { data } = await apiClient.put(
    `/auctions/admin/${id}/images`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: UPLOAD_TIMEOUT_MS,
    },
  );
  invalidateCache();
  return data.data.vehicle;
};

export const removeAuctionImage = async (id, publicId) => {
  const { data } = await apiClient.delete(`/auctions/admin/${id}/images`, {
    data: { public_id: publicId },
  });
  invalidateCache();
  return data.data.vehicle;
};

export const reorderAuctionImages = async (id, order) => {
  const { data } = await apiClient.patch(
    `/auctions/admin/${id}/images/reorder`,
    { order },
  );
  invalidateCache();
  return data.data.vehicle;
};

export const fetchAdminAuctionRequests = async (params = {}) => {
  const { data } = await apiClient.get("/auctions/admin/requests", { params });
  return data.data; // { requests, pagination }
};

export const fetchAdminAuctionRequest = async (id) => {
  const { data } = await apiClient.get(`/auctions/admin/requests/${id}`);
  return data.data.request;
};

export const updateAuctionRequestStatus = async (id, status, note) => {
  const { data } = await apiClient.patch(
    `/auctions/admin/requests/${id}/status`,
    {
      status,
      ...(note ? { note } : {}),
    },
  );
  return data.data.request;
};

export const createQuotation = async (requestId, payload) => {
  const { data } = await apiClient.post(
    `/auctions/admin/requests/${requestId}/quotations`,
    payload,
  );
  return data.data.quotation;
};

export const fetchQuotations = async (requestId) => {
  const { data } = await apiClient.get(
    `/auctions/admin/requests/${requestId}/quotations`,
  );
  return data.data.quotations;
};

export const sendQuotation = async (id) => {
  const { data } = await apiClient.patch(
    `/auctions/admin/quotations/${id}/send`,
  );
  return data.data.quotation;
};

export const approveQuotation = async (id, byCustomerName) => {
  const { data } = await apiClient.patch(
    `/auctions/admin/quotations/${id}/approve`,
    { byCustomerName },
  );
  return data.data.quotation;
};

export const rejectQuotation = async (id, byCustomerName) => {
  const { data } = await apiClient.patch(
    `/auctions/admin/quotations/${id}/reject`,
    { byCustomerName },
  );
  return data.data.quotation;
};

export const createBidRecord = async (requestId, payload) => {
  const { data } = await apiClient.post(
    `/auctions/admin/requests/${requestId}/bids`,
    payload,
  );
  return data.data.bid;
};

export const fetchBids = async (requestId) => {
  const { data } = await apiClient.get(
    `/auctions/admin/requests/${requestId}/bids`,
  );
  return data.data.bids;
};

export const createShipment = async (requestId, payload) => {
  const { data } = await apiClient.post(
    `/auctions/admin/requests/${requestId}/shipments`,
    payload,
  );
  return data.data.shipment;
};

export const updateShipment = async (id, payload) => {
  const { data } = await apiClient.patch(
    `/auctions/admin/shipments/${id}`,
    payload,
  );
  return data.data.shipment;
};

export const fetchShipmentByRequest = async (requestId) => {
  const { data } = await apiClient.get(
    `/auctions/admin/requests/${requestId}/shipments`,
  );
  return data.data.shipment;
};
