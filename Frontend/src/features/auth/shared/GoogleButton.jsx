import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchGoogleStatus } from "../../../services/auth/authApi.js";
import { BASE_URL } from "../../../services/api/client.js";

// Official multi-colour Google "G" mark.
export const GoogleIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
    />
    <path
      fill="#FF3D00"
      d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
    />
  </svg>
);

// Continue with Google   full-page redirect into the backend OAuth
// authorization-code flow. ALWAYS visible on seller sign-up/sign-in.
// When the deployment has no Google credentials yet (backend reports
// enabled:false) clicking shows a clear message instead of leaving
// the page; if the status check itself fails, the link still goes to
// the backend start endpoint, which redirects back with a message
// when unconfigured.
export const GoogleButton = ({ compact = false }) => {
  const { t } = useTranslation("seller");
  const [enabled, setEnabled] = useState(null);
  const [showUnavailable, setShowUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchGoogleStatus()
      .then((value) => {
        if (!cancelled) setEnabled(Boolean(value));
      })
      .catch(() => {
        if (!cancelled) setEnabled(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClick = (event) => {
    if (enabled === false) {
      event.preventDefault();
      setShowUnavailable(true);
    }
  };

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <a
        href={`${BASE_URL}/sellers/google/start`}
        onClick={handleClick}
        className={
          compact
            ? "flex h-[38px] w-full items-center justify-center gap-2.5 rounded-md border border-steel bg-graphite-950 text-[13px] font-semibold text-bone transition-colors hover:bg-graphite-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            : "flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-card bg-white text-sm font-semibold text-[#252722] shadow-sm transition-colors hover:bg-[#F8F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        }
      >
        <GoogleIcon className={compact ? "h-[18px] w-[18px]" : "h-5 w-5"} />
        <span>{t("auth.continueWithGoogle")}</span>
      </a>
      {showUnavailable && (
        <p
          role="status"
          className="rounded-md border border-steel bg-graphite-100 px-3 py-2.5 text-xs leading-relaxed font-medium text-bone"
        >
          {t("auth.googleNotConfigured")}
        </p>
      )}
      {!compact && (
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-card" />
        <span className="text-xs uppercase tracking-wider text-ash">
          {t("auth.orWithEmail")}
        </span>
        <span className="h-px flex-1 bg-card" />
      </div>
      )}
    </div>
  );
};
