import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useEscapeKey } from "../../../shared/hooks/useEscapeKey.js";
import { CloseIcon } from "../../../shared/components/icons.jsx";
import logoLight from "../../../assets/safarLogo-Light.svg";
import logoDark from "../../../assets/safarLogo-Dark.svg";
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
          mode === "signUp" ? t("auth.signUpNow") : t("auth.welcomeBack")
        }
        className={`relative max-h-[calc(100dvh-1.5rem)] w-full max-w-[380px] overflow-y-auto overscroll-contain rounded-md border border-steel bg-graphite-950 p-5 pt-[23px] shadow-card motion-safe:transition-all motion-safe:duration-200 sm:max-h-[calc(100dvh-2rem)] sm:max-w-[420px] sm:p-6 sm:pt-[27px] lg:max-w-[440px] lg:p-7 lg:pt-[31px] ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-[0.98] opacity-0"
        }`}
      >
       
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <span className="relative inline-grid items-center justify-items-start">
            <img
              src={logoLight}
              alt=""
              className="logo-light h-6 w-auto object-contain"
            />
            <img
              src={logoDark}
              alt=""
              className="logo-dark h-6 w-auto object-contain"
            />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon("actions.close")}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-steel text-ash transition-colors hover:bg-graphite-100 hover:text-bone focus:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            <CloseIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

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
              title: t("auth.welcomeBack"),
              subtitle: t("auth.pleaseLogin"),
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
