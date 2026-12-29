import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { adminSession, sellerSession } from "../../services/api/client.js";
import {
  loginSuperadmin as apiLoginSuperadmin,
  loginSeller as apiLoginSeller,
  logoutAdmin as apiLogoutAdmin,
  logoutSeller as apiLogoutSeller,
  registerAdmin as apiRegister,
  refreshSession as apiRefreshAdminSession,
  refreshSellerSession as apiRefreshSellerSession,
  fetchMe as apiFetchAdminMe,
  fetchSellerMe as apiFetchSellerMe,
} from "../../services/auth/authApi.js";

const AuthContext = createContext(null);

export const dashboardPathForRole = (role) =>
  role === "seller" || role === "manager"
    ? "/seller/dashboard"
    : "/admin/dashboard";

// Where a role signs in again: superadmin has a full login page;
// sellers use the centered modal window opened over the home page.
export const loginPathForRole = (role) =>
  role === "seller" || role === "manager" ? "/?auth=signin" : "/admin/login";

// Stable per-role API bundles (module-level so hooks don't re-run).
const SUPERADMIN_API = {
  login: apiLoginSuperadmin,
  logout: apiLogoutAdmin,
  refresh: apiRefreshAdminSession,
  me: apiFetchAdminMe,
};
const SELLER_API = {
  login: apiLoginSeller,
  logout: apiLogoutSeller,
  refresh: apiRefreshSellerSession,
  me: apiFetchSellerMe,
};

// ─── One independent session ─────────────────────────────────────────────────
// Owns a single role's auth state: its profile, its status, and its login /
// logout actions. Two instances run side by side (superadmin + seller) and
// never share state   logging out, expiring, or refreshing one cannot affect
// the other. Each listens only to its own session client's logout event.
const useRoleSession = ({ session, api }) => {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("checking");
  // Guards against concurrent bootstraps (e.g. React StrictMode double
  // effects in dev): a second bootstrap awaits the in-flight one instead
  // of firing a duplicate refresh, which would look like token reuse and
  // revoke the session on the backend.
  const bootstrapPromise = useRef(null);

  const bootstrap = useCallback(async () => {
    if (!bootstrapPromise.current) {
      bootstrapPromise.current = (async () => {
        try {
          await api.refresh();
          const me = await api.me();
          setUser(me);
          setStatus("authenticated");
        } catch {
          session.clearAccessToken();
          setUser(null);
          setStatus("guest");
        } finally {
          bootstrapPromise.current = null;
        }
      })();
    }
    return bootstrapPromise.current;
  }, [session, api]);

  useEffect(() => {
    bootstrap();
    const handleForcedLogout = () => {
      setUser(null);
      setStatus("guest");
    };
    window.addEventListener(session.logoutEvent, handleForcedLogout);
    return () =>
      window.removeEventListener(session.logoutEvent, handleForcedLogout);
  }, [bootstrap, session]);

  const login = useCallback(
    async (credentials) => {
      const me = await api.login(credentials);
      setUser(me);
      setStatus("authenticated");
      return me;
    },
    [api],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setStatus("guest");
  }, [api]);

  // Used when a session is established outside login() (one-time admin
  // registration) so the state stays in sync with the client's token.
  const syncUser = useCallback((me) => {
    setUser(me);
    setStatus(me ? "authenticated" : "guest");
  }, []);

  // Re-read the profile from the backend. Verification decisions happen
  // in the ADMIN's session, so a seller who stays signed in must pick
  // up the new status without a manual re-login: callers refresh on
  // dashboard/banner mount, and the provider refreshes on tab focus.
  const refreshUser = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
      setStatus("authenticated");
      return me;
    } catch {
      return null;
    }
  }, [api]);

  useEffect(() => {
    if (status !== "authenticated") return undefined;
    const refresh = () => {
      if (document.visibilityState === "visible") refreshUser();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [status, refreshUser]);

  return useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === "authenticated",
      isChecking: status === "checking",
      login,
      logout,
      syncUser,
      refreshUser,
    }),
    [user, status, login, logout, syncUser, refreshUser],
  );
};

export const AuthProvider = ({ children }) => {
  const superadmin = useRoleSession({
    session: adminSession,
    api: SUPERADMIN_API,
  });
  const seller = useRoleSession({
    session: sellerSession,
    api: SELLER_API,
  });

  const value = useMemo(
    () => ({ superadmin, seller, manager: seller }),
    [superadmin, seller],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

const useAuthContext = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
};

// ─── Direct per-role hooks ───────────────────────────────────────────────────
// Prefer these in new code: they make it explicit which session you need.
export const useAdminAuth = () => useAuthContext().superadmin;
export const useSellerAuth = () => useAuthContext().seller;
export const useManagerAuth = useSellerAuth;

// ─── Backward-compatible hook ────────────────────────────────────────────────
// Returns the session for the current area, so every existing call site
// (layouts, pages, RoleRoute, GuestOnlyRoute) keeps working unchanged:
//   - under /seller/* → the seller session
//   - everywhere else  → the superadmin session
export const useAuth = () => {
  const ctx = useAuthContext();
  const isSellerArea =
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/seller/");
  const session = isSellerArea ? ctx.seller : ctx.superadmin;

  const loginAs = useCallback(
    async (role, credentials) => {
      const target =
        role === "seller" || role === "manager" ? ctx.seller : ctx.superadmin;
      return target.login(credentials);
    },
    [ctx],
  );

  const register = useCallback(
    async (payload) => {
      const me = await apiRegister(payload);
      ctx.superadmin.syncUser(me);
      return me;
    },
    [ctx],
  );

  return useMemo(
    () => ({
      admin: session.user,
      status: session.status,
      isAuthenticated: session.isAuthenticated,
      isChecking: session.isChecking,
      // Role-specific login. The backend enforces the role and issues no
      // tokens on a role mismatch, so a seller cannot use the admin login
      // (or vice versa) even with a correct password.
      loginAs,
      loginSuperadmin: ctx.superadmin.login,
      loginSeller: ctx.seller.login,
      loginManager: ctx.seller.login,
      syncSeller: ctx.seller.syncUser,
      refreshUser: session.refreshUser,
      refreshSeller: ctx.seller.refreshUser,
      // Legacy login() kept for existing callers: it is now superadmin-only.
      login: ctx.superadmin.login,
      register,
      logout: session.logout,
      dashboardPath: dashboardPathForRole(session.user?.role),
      // Escape hatches for components that genuinely need both sessions.
      superadminSession: ctx.superadmin,
      sellerSession: ctx.seller,
      managerSession: ctx.seller,
    }),
    [ctx, session, loginAs, register],
  );
};
