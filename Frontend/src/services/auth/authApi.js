// Auth API   every function is explicitly wired to ONE session client:
//   - adminSession   → superadmin (cookie: adminRefreshToken)
//   - sellerSession → seller   (cookie: sellerRefreshToken)
//
// Auth calls must never go through the area-aware apiClient facade:
// login/logout/refresh/me have to target a specific session even when
// called from a page whose URL belongs to the other area.
import {
  adminSession,
  sellerSession,
  getActiveApiClient,
} from "../api/client.js";

// ─── Superadmin session ─────────────────────────────────────────────────────

// POST /api/admin/register   one-time only, backend rejects if an admin exists
export const registerAdmin = async ({ username, email, password }) => {
  const { data } = await adminSession.instance.post("/admin/register", {
    username,
    email,
    password,
  });
  adminSession.setAccessToken(data.data.accessToken);
  return data.data.admin;
};

// POST /api/admin/login   SUPERADMIN only.
// The backend enforces expectedRole="superadmin" and issues no tokens
// for a seller account, even with a correct password.
export const loginSuperadmin = async ({ email, password }) => {
  const { data } = await adminSession.instance.post("/admin/login", {
    email,
    password,
  });
  adminSession.setAccessToken(data.data.accessToken);
  return data.data.admin;
};

// Backward-compatible alias. Existing code calling loginAdmin now gets
// the superadmin-only login. Prefer loginSuperadmin / loginSeller.
export const loginAdmin = loginSuperadmin;

// POST /api/admin/logout   protected. Clears only the superadmin session:
// the backend clears the adminRefreshToken cookie and revokes only this
// account's tokens. A seller session in the same browser is untouched.
export const logoutAdmin = async () => {
  try {
    await adminSession.instance.post("/admin/logout");
  } finally {
    adminSession.clearAccessToken();
  }
};

// POST /api/admin/refresh   uses the HttpOnly adminRefreshToken cookie
export const refreshSession = async () => {
  const { data } = await adminSession.instance.post("/admin/refresh");
  adminSession.setAccessToken(data.data.accessToken);
  return data.data.accessToken;
};

// GET /api/admin/me   protected, superadmin-only
export const fetchMe = async () => {
  const { data } = await adminSession.instance.get("/admin/me");
  return data.data.admin;
};

// ─── Seller session ────────────────────────────────────────────────────────

// POST /api/sellers/login   SELLER only.
export const loginSeller = async ({ email, password }) => {
  const { data } = await sellerSession.instance.post("/sellers/login", {
    email,
    password,
  });
  sellerSession.setAccessToken(data.data.accessToken);
  return data.data.admin;
};

// POST /api/sellers/logout   protected. Clears only the seller session:
// the backend clears the sellerRefreshToken cookie and revokes only this
// account's tokens. A superadmin session in the same browser is untouched.
export const logoutSeller = async () => {
  try {
    await sellerSession.instance.post("/sellers/logout");
  } finally {
    sellerSession.clearAccessToken();
  }
};

// POST /api/sellers/refresh   uses the HttpOnly sellerRefreshToken cookie
export const refreshSellerSession = async () => {
  const { data } = await sellerSession.instance.post("/sellers/refresh");
  sellerSession.setAccessToken(data.data.accessToken);
  return data.data.accessToken;
};

// GET /api/sellers/me   protected, seller-only
export const fetchSellerMe = async () => {
  const { data } = await sellerSession.instance.get("/sellers/me");
  return data.data.admin;
};

// ─── Seller registration (public, seller-area pages) ───────

// POST /api/sellers/register   public. Creates the seller account and
// emails a 6-digit code; NO session is issued until the code is
// confirmed via verifySellerEmail below.
export const registerSeller = async ({
  username,
  name,
  email,
  password,
  confirmPassword,
}) => {
  const { data } = await sellerSession.instance.post("/sellers/register", {
    username: name || username,
    email,
    password,
    confirmPassword,
  });
  return data.data; // { emailVerificationRequired, email, codeSent }
};
export const registerManager = registerSeller;

// POST /api/sellers/verify-email   public. Correct code activates the
// account and returns the dashboard session.
export const verifySellerEmail = async ({ email, code }) => {
  const { data } = await sellerSession.instance.post("/sellers/verify-email", {
    email,
    code,
  });
  sellerSession.setAccessToken(data.data.accessToken);
  return data.data.admin;
};

// POST /api/sellers/resend-email-code   public, generic response.
export const resendSellerEmailCode = async ({ email }) => {
  const { data } = await sellerSession.instance.post(
    "/sellers/resend-email-code",
    { email },
  );
  return data.data;
};

// ─── Seller management (superadmin only) ───────────────────────────────────

// GET /api/sellers   superadmin only
export const fetchSellers = async () => {
  const { data } = await adminSession.instance.get("/sellers");
  return data.data.sellers;
};

// PATCH /api/sellers/:id/activate   superadmin only.
export const activateSeller = async (id) => {
  const { data } = await adminSession.instance.patch(`/sellers/${id}/activate`);
  return data.data.seller;
};

// PATCH /api/sellers/:id/deactivate   superadmin only.
export const deactivateSeller = async (id) => {
  const { data } = await adminSession.instance.patch(
    `/sellers/${id}/deactivate`,
  );
  return data.data.seller;
};

// DELETE /api/sellers/:id   superadmin only.
export const deleteSeller = async (id) => {
  const { data } = await adminSession.instance.delete(`/sellers/${id}`);
  return data.message;
};

// ─── Shared account actions ─────────────────────────────────────────────────

// PATCH /api/admin/change-password   protected. The ProfilePage lives in
// BOTH areas, so this uses the current area's session client: a seller
// changing their password sends the seller token, a superadmin sends the
// superadmin token. The backend clears that role's refresh cookie.
export const changePassword = async ({
  currentPassword,
  newPassword,
  confirmPassword,
}) => {
  const { data } = await getActiveApiClient().patch("/admin/change-password", {
    currentPassword,
    newPassword,
    confirmPassword,
  });
  return data.data;
};

// ─── Superadmin password recovery (public) ──────────────────────────────────

// POST /api/admin/forgot-password   public. Always returns a generic message.
export const forgotPassword = async ({ email }) => {
  const { data } = await adminSession.instance.post("/admin/forgot-password", {
    email,
  });
  return data.data;
};

// POST /api/admin/resend-otp   public.
export const resendOtp = async ({ email }) => {
  const { data } = await adminSession.instance.post("/admin/resend-otp", {
    email,
  });
  return data.data;
};

// POST /api/admin/verify-reset-otp   public. Returns a short-lived resetToken.
export const verifyResetOtp = async ({ email, otp }) => {
  const { data } = await adminSession.instance.post("/admin/verify-reset-otp", {
    email,
    otp,
  });
  return data.data.resetToken;
};

// POST /api/admin/reset-password   public, authorized via resetToken.
export const resetPassword = async ({
  email,
  resetToken,
  newPassword,
  confirmPassword,
}) => {
  const { data } = await adminSession.instance.post("/admin/reset-password", {
    email,
    resetToken,
    newPassword,
    confirmPassword,
  });
  return data.data;
};

// ─── Seller password recovery (public, seller-area pages) ─────────────────

// POST /api/sellers/forgot-password   public. Always returns a generic message.
export const forgotSellerPassword = async ({ email }) => {
  const { data } = await sellerSession.instance.post(
    "/sellers/forgot-password",
    { email },
  );
  return data.data;
};

// POST /api/sellers/resend-otp   public.
export const resendSellerOtp = async ({ email }) => {
  const { data } = await sellerSession.instance.post("/sellers/resend-otp", {
    email,
  });
  return data.data;
};

// POST /api/sellers/verify-reset-otp   public. Returns a short-lived resetToken.
export const verifySellerResetOtp = async ({ email, otp }) => {
  const { data } = await sellerSession.instance.post(
    "/sellers/verify-reset-otp",
    { email, otp },
  );
  return data.data.resetToken;
};

// POST /api/sellers/reset-password   public, authorized via resetToken.
export const resetSellerPassword = async ({
  email,
  resetToken,
  newPassword,
  confirmPassword,
}) => {
  const { data } = await sellerSession.instance.post(
    "/sellers/reset-password",
    {
      email,
      resetToken,
      newPassword,
      confirmPassword,
    },
  );
  return data.data;
};

// Legacy aliases   managers are sellers now.
export const loginManager = loginSeller;
export const logoutManager = logoutSeller;
export const refreshManagerSession = refreshSellerSession;
export const fetchManagerMe = fetchSellerMe;
export const fetchManagers = fetchSellers;
export const activateManager = activateSeller;
export const deactivateManager = deactivateSeller;
export const deleteManager = deleteSeller;
export const forgotManagerPassword = forgotSellerPassword;
export const resendManagerResetOtp = resendSellerOtp;
export const verifyManagerResetOtp = verifySellerResetOtp;
export const resetManagerPassword = resetSellerPassword;

// ─── Seller profile / verification / notifications ─────────────────────

export const fetchGoogleStatus = async () => {
  const { data } = await sellerSession.instance.get("/sellers/google/status");
  return data.data.enabled;
};

// POST /api/sellers/google/exchange   trades the one-time handoff code
// from the OAuth callback redirect for the seller session.
export const exchangeGoogleHandoff = async (code) => {
  const { data } = await sellerSession.instance.post(
    "/sellers/google/exchange",
    {
      code,
    },
  );
  sellerSession.setAccessToken(data.data.accessToken);
  return data.data.admin;
};

export const updateSellerProfile = async (changes) => {
  const { data } = await sellerSession.instance.patch(
    "/sellers/profile",
    changes,
  );
  return data.data.admin;
};

export const submitSellerVerification = async (fields, documents = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) formData.append(key, value);
  });
  documents.forEach((file) => formData.append("documents", file));
  const { data } = await sellerSession.instance.post(
    "/sellers/verification",
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    },
  );
  return data.data.admin;
};

export const setSellerPassword = async ({ newPassword, confirmPassword }) => {
  const { data } = await sellerSession.instance.post("/sellers/set-password", {
    newPassword,
    confirmPassword,
  });
  sellerSession.clearAccessToken();
  return data.data;
};

export const fetchNotifications = async () => {
  const { data } = await getActiveApiClient().get("/sellers/notifications");
  return data.data;
};

export const markNotificationsRead = async (ids) => {
  const { data } = await getActiveApiClient().patch(
    "/sellers/notifications/read",
    { ids },
  );
  return data.data;
};

// ─── Admin Seller Management ───────────────────────────────────────────

const sellerDecision =
  (action) =>
  async (id, reason = "") => {
    const { data } = await adminSession.instance.patch(
      `/sellers/${id}/${action}`,
      { reason },
    );
    return data.data.seller;
  };
export const approveSeller = sellerDecision("approve");
export const rejectSeller = sellerDecision("reject");
export const requestSellerInfo = sellerDecision("request-info");

export const fetchSellerById = async (id) => {
  const { data } = await adminSession.instance.get(`/sellers/${id}`);
  return data.data.seller;
};

export const downloadSellerDocument = async (
  sellerId,
  documentId,
  filename,
) => {
  const response = await adminSession.instance.get(
    `/sellers/${sellerId}/documents/${documentId}`,
    { responseType: "blob" },
  );
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "verification-document";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export const fetchActivityLog = async () => {
  const { data } = await adminSession.instance.get("/sellers/activity-log");
  return data.data.entries;
};
