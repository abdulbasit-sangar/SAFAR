import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useEscapeKey } from "../../../shared/hooks/useEscapeKey.js";
import { CloseIcon } from "../../../shared/components/icons.jsx";
import LoginPage from "../login/LoginPage.jsx";
import SellerSignUpForm from "../seller-register/SellerSignUpForm.jsx";
import { safeSellerReturnPath } from "../../../shared/utils/authReturnPath.js";

// Centered Sign In / Sign Up window over the current page   the only
// seller auth UI (the duplicate full pages were removed; old
// /seller/login and /seller/register URLs redirect home and open
// this window). Validation, Google sign-in, and the email-code step
// are the shared form logic. Switching between Sign In and Sign Up
// happens inside the window. On success the seller returns to the
// validated returnTo page, or the dashboard.
export const AuthModal = ({ mode, error, returnTo, onModeChange, onClose }) => {
  const { t } = useTranslation("seller");
  const { t: tCommon } = useTranslation("common");
  const navigate = useNavigate();
  const panelRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const open = Boolean(mode);

  useEscapeKey(onClose, open);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const frame = requestAnimationFrame(() => {
      setVisible(true);
      panelRef.current
        ?.querySelector("input:not([type='hidden'])")
        ?.focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(frame);
      setVisible(false);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const handleSuccess = () => {
    onClose();
    navigate(safeSellerReturnPath(returnTo) || "/seller/dashboard", {
      replace: true,
    });
  };

  return (
    <div
      className={`fixed inset-0 z-[70] flex items-center justify-center bg-graphite/55 p-3 backdrop-blur-sm motion-safe:transition-opacity motion-safe:duration-200 sm:p-4 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === "signUp" ? t("auth.signUpTitle") : t("auth.signInTitle")
        }
        className={`relative max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-premium-lg glass-panel-strong p-5 shadow-2xl motion-safe:transition-all motion-safe:duration-200 sm:max-h-[calc(100dvh-2rem)] sm:p-6 ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-[0.98] opacity-0"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={tCommon("actions.close")}
          className="absolute end-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        >
          <CloseIcon className="h-5 w-5" aria-hidden="true" />
        </button>

        {mode === "signUp" ? (
          <SellerSignUpForm
            onSuccess={handleSuccess}
            onSwitchMode={() => onModeChange("signIn")}
          />
        ) : (
          <LoginPage
            embedded
            expectedRole="seller"
            dashboardPath="/seller/dashboard"
            initialError={error}
            heading={{
              eyebrow: t("auth.eyebrow"),
              title: t("auth.signInTitle"),
              subtitle: t("auth.signInSubtitle"),
            }}
            onSuccess={handleSuccess}
            onSwitchMode={() => onModeChange("signUp")}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
};
