import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { exchangeGoogleHandoff } from "../../../services/auth/authApi.js";
import { useSellerAuth } from "../../../store/auth/AuthContext.jsx";

// Landing page for the Google OAuth callback. The backend redirects
// here with a short-lived single-use code; exchanging it over XHR
// returns the access token in the response body (same mechanism as
// email login), so sign-in does not depend on the cross-host refresh
// cookie being accepted as third-party. The code is removed from the
// URL immediately via replace navigation.
export const GoogleCompletePage = () => {
  const { t } = useTranslation("seller");
  const location = useLocation();
  const navigate = useNavigate();
  const { syncUser } = useSellerAuth();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const code = new URLSearchParams(location.search).get("code");
    if (!code) {
      navigate("/seller/login?error=google_failed", { replace: true });
      return;
    }
    exchangeGoogleHandoff(code)
      .then((me) => {
        syncUser(me);
        navigate("/seller/dashboard", { replace: true });
      })
      .catch(() => {
        navigate("/seller/login?error=google_failed", { replace: true });
      });
  }, [location.search, navigate, syncUser]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <p role="status" className="text-sm font-medium text-ash">
        {t("auth.completingGoogleSignIn")}
      </p>
    </div>
  );
};

export default GoogleCompletePage;
