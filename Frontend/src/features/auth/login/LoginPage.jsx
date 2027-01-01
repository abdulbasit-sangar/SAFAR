import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../../store/auth/AuthContext.jsx";
import { useToast } from "../../../store/ui/ToastContext.jsx";
import { Input } from "../../../shared/components/Input.jsx";
import { Button } from "../../../shared/components/Button.jsx";
import {
  AuthShell,
  AuthHeading,
  AuthCardPanel,
  AuthFormError,
  AuthFootnote,
} from "../shared/AuthCard.jsx";
import {
  validateLoginForm,
  hasErrors,
} from "../../../shared/utils/validators.js";
import { parseApiError } from "../../../services/api/client.js";
import { EyeIcon, EyeOffIcon } from "../../../shared/components/icons.jsx";
import { GoogleButton } from "../shared/GoogleButton.jsx";
import { EmailCodeForm } from "../shared/EmailCodeForm.jsx";

// Shared login form:
//   AdminLoginPage -> expectedRole="superadmin", dashboard "/admin/dashboard"
//     (full page at /admin/login, untouched)
//   AuthModal      -> expectedRole="seller", embedded in the centered
//     Sign In window (the duplicate full seller page was removed)
// The role is enforced by the BACKEND (loginSuperadmin / loginSeller).
// This page only routes the user to the right place after the backend
// answers. Backend codes handled here:
//   ACCOUNT_DEACTIVATED -> inline error, no session is created
//   ROLE_MISMATCH       -> inline error + link to the other login page
export const getAuthErrorCode = (err) => err?.response?.data?.code || null;

export default function LoginPage({
  expectedRole = "superadmin",
  heading,
  dashboardPath,
  // Embedded = rendered inside the centered AuthModal window instead
  // of a full page. Same form/logic; onSuccess replaces navigation,
  // onSwitchMode swaps to Sign Up inside the window, onClose closes
  // the window before following the forgot-password link.
  embedded = false,
  initialError = null,
  onSuccess,
  onSwitchMode,
  onClose,
}) {
  const { t } = useTranslation("auth");
  const { t: tSeller } = useTranslation("seller");
  const { loginAs, syncSeller } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const dashboard =
    dashboardPath ||
    (expectedRole === "seller" ? "/seller/dashboard" : "/admin/dashboard");
  const isSeller = expectedRole === "seller";
  const googleError =
    initialError || new URLSearchParams(location.search).get("error");

  const [form, setForm] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Seller whose email code is still owed: { email } shows code entry.
  const [codeStep, setCodeStep] = useState(null);

  const updateField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = validateLoginForm(form);
    setFieldErrors(errors);
    setFormError(null);
    if (hasErrors(errors)) return;

    setSubmitting(true);
    try {
      const me = await loginAs(expectedRole, form);
      toast.success(t("login.success"));
      // Never trust a stored `from` path from the other area: a seller
      // who was bounced from /admin/... must not land back in /admin.
      const fromPath = location.state?.from?.pathname;
      const fromArea = fromPath?.startsWith("/seller/")
        ? "seller"
        : fromPath?.startsWith("/admin/")
          ? "superadmin"
          : null;
      const redirectTo =
        fromArea === expectedRole
          ? fromPath
          : me?.role === "seller"
            ? "/seller/dashboard"
            : "/admin/dashboard";
      if (onSuccess) onSuccess();
      else navigate(redirectTo || dashboard, { replace: true });
    } catch (err) {
      // Correct password but email code still owed: backend sent a
      // fresh code   go straight to code entry, then the dashboard.
      if (isSeller && getAuthErrorCode(err) === "EMAIL_NOT_VERIFIED") {
        setCodeStep({ email: form.email.trim().toLowerCase() });
        toast.success(tSeller("auth.emailCode.sentToast"));
        return;
      }
      const parsed = parseApiError(err);
      setFormError(parsed.errors.length ? parsed.errors : [parsed.message]);
      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <>
      <AuthHeading
        eyebrow={heading?.eyebrow || t("login.eyebrow")}
        title={heading?.title || t("login.title")}
        subtitle={heading?.subtitle}
        compact={embedded}
      />

      <AuthCardPanel flat={embedded}>
        {isSeller && codeStep ? (
          <EmailCodeForm
            email={codeStep.email}
            notice={tSeller("auth.emailCode.sentNotice", {
              email: codeStep.email,
            })}
            onVerified={(me) => {
              syncSeller(me);
              toast.success(t("login.success"));
              if (onSuccess) onSuccess();
              else navigate("/seller/dashboard", { replace: true });
            }}
          />
        ) : (
          <>
            <div className={embedded ? "space-y-3" : "space-y-4"}>
              {isSeller && <GoogleButton compact={embedded} />}
              {isSeller && googleError && (
                <AuthFormError
                  messages={[
                    googleError === "google_admin_email"
                      ? tSeller("auth.googleAdminEmail")
                      : googleError === "google_not_configured"
                        ? tSeller("auth.googleNotConfigured")
                        : tSeller("auth.googleFailed"),
                  ]}
                />
              )}
            </div>
            <form
              onSubmit={handleSubmit}
              className={embedded ? "mt-3.5 space-y-3" : "mt-4 space-y-4"}
              noValidate
            >
              <AuthFormError messages={formError} />

              <Input
                compact={embedded}
                label={
                  embedded ? tSeller("auth.emailAddress") : t("common.email")
                }
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={updateField("email")}
                error={fieldErrors.email}
              />
              <div className="relative">
                <Input
                  compact={embedded}
                  label={t("common.password")}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={form.password}
                  onChange={updateField("password")}
                  error={fieldErrors.password}
                  className={embedded ? "pe-10" : "pe-12"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className={
                    embedded
                      ? "absolute end-2.5 top-[18px] flex h-[38px] items-center justify-center text-ash transition-colors hover:text-bone focus:outline-none"
                      : "absolute end-3.5 top-[22px] h-11 flex items-center justify-center text-ash hover:text-bone transition-colors focus:outline-none"
                  }
                  aria-label={
                    showPassword
                      ? t("common.hidePassword")
                      : t("common.showPassword")
                  }
                >
                  {showPassword ? (
                    <EyeOffIcon className={embedded ? "h-4 w-4" : "h-[18px] w-[18px]"} />
                  ) : (
                    <EyeIcon className={embedded ? "h-4 w-4" : "h-[18px] w-[18px]"} />
                  )}
                </button>
              </div>

              <div className="flex justify-end">
                <Link
                  to={
                    isSeller
                      ? "/seller/forgot-password"
                      : "/admin/forgot-password"
                  }
                  onClick={onClose}
                  className="text-[11px] font-medium text-brass-dark hover:underline"
                >
                  {t("login.forgot")}
                </Link>
              </div>

              <Button
                type="submit"
                variant="primary"
                size={embedded ? "auth" : "md"}
                className="w-full"
                loading={submitting}
              >
                {t("common.signIn")}
              </Button>
            </form>
          </>
        )}
      </AuthCardPanel>

      {isSeller ? (
        <AuthFootnote compact={embedded}>
          {tSeller("auth.dontHaveAccount")}{" "}
          <button
            type="button"
            onClick={onSwitchMode}
            className="text-brass-dark font-medium hover:underline"
          >
            {tSeller("auth.signUp")}
          </button>
        </AuthFootnote>
      ) : (
        <AuthFootnote>
          {t("login.firstTime")}{" "}
          <Link
            to="/admin/register"
            className="text-brass-dark font-medium hover:underline"
          >
            {t("login.registerInitial")}
          </Link>
        </AuthFootnote>
      )}
    </>
  );

  return embedded ? (
    <div className="w-full">{content}</div>
  ) : (
    <AuthShell>{content}</AuthShell>
  );
}
