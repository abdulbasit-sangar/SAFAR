import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSellerAuth } from "../../../store/auth/AuthContext.jsx";
import { safeSellerReturnPath } from "../../../shared/utils/authReturnPath.js";

// Global Sign In / Sign Up window state. The centered modal is the
// ONLY seller auth UI: every entry point (Account dropdown, mobile
// drawer, route guards, old /seller/login bookmarks, Google error
// returns, forgot-password back link) opens this window instead of
// navigating to a full page.
//
// Deep-link mechanism: "/?auth=signin" or "/?auth=signup" (optionally
// "&error=google_failed"). The provider opens the window, then strips
// the parameters with a replace navigation, so refreshing or sharing
// the cleaned URL does not reopen it. A guard redirect may also pass
// router state { from } — after sign-in the seller returns to that
// page, validated by safeSellerReturnPath (seller area only, never
// an external URL).
const AuthModal = lazy(() =>
  import("./AuthModal.jsx").then((module) => ({
    default: module.AuthModal,
  })),
);

const AuthModalContext = createContext({
  openAuth: () => {},
  closeAuth: () => {},
});

export const useAuthModal = () => useContext(AuthModalContext);

const GOOGLE_ERRORS = new Set([
  "google_failed",
  "google_admin_email",
  "google_not_configured",
]);

export const AuthModalProvider = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isChecking } = useSellerAuth();
  // null | { mode: "signIn" | "signUp", returnTo, error }
  const [authState, setAuthState] = useState(null);

  const openAuth = useCallback((mode, options = {}) => {
    setAuthState({
      mode: mode === "signUp" ? "signUp" : "signIn",
      returnTo: safeSellerReturnPath(options.returnTo),
      error: GOOGLE_ERRORS.has(options.error) ? options.error : null,
    });
  }, []);

  const closeAuth = useCallback(() => setAuthState(null), []);

  // Auto-open from ?auth=signin|signup, then clean the URL.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const auth = params.get("auth");
    if (auth !== "signin" && auth !== "signup") return;
    if (isChecking) return;

    params.delete("auth");
    const error = params.get("error");
    params.delete("error");
    const search = params.toString();

    if (isAuthenticated) {
      // Already signed in: old login bookmarks land on the dashboard,
      // exactly as the removed GuestOnlyRoute pages behaved.
      navigate("/seller/dashboard", { replace: true });
      return;
    }

    const from = location.state?.from;
    openAuth(auth === "signup" ? "signUp" : "signIn", {
      returnTo: from ? `${from.pathname || ""}${from.search || ""}` : null,
      error,
    });
    navigate(
      { pathname: location.pathname, search: search ? `?${search}` : "" },
      { replace: true, state: location.state },
    );
  }, [location, navigate, openAuth, isAuthenticated, isChecking]);

  const value = useMemo(
    () => ({ openAuth, closeAuth }),
    [openAuth, closeAuth],
  );

  return (
    <AuthModalContext.Provider value={value}>
      {children}
      {authState && (
        <Suspense fallback={null}>
          <AuthModal
            mode={authState.mode}
            error={authState.error}
            returnTo={authState.returnTo}
            onModeChange={(mode) =>
              setAuthState((prev) =>
                prev ? { ...prev, mode, error: null } : prev,
              )
            }
            onClose={closeAuth}
          />
        </Suspense>
      )}
    </AuthModalContext.Provider>
  );
};
