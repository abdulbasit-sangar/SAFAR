import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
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
import { GoogleButton } from "../shared/GoogleButton.jsx";
import { EmailCodeForm } from "../shared/EmailCodeForm.jsx";
import { registerSeller } from "../../../services/auth/authApi.js";
import { parseApiError } from "../../../services/api/client.js";
import { EyeIcon, EyeOffIcon } from "../../../shared/components/icons.jsx";

// Route: /seller/register — name + email + password, or Google.
// Email/password: a 6-digit code is emailed and must be entered before
// the dashboard opens. Google emails are already verified by Google.
// Seller-profile verification afterwards gates publishing.
export default function SellerRegisterPage({
  // Embedded = inside the centered AuthModal window (same form/logic
  // as the full page; onSuccess replaces navigation, onSwitchMode
  // swaps to Sign In inside the window).
  embedded = false,
  onSuccess,
  onSwitchMode,
} = {}) {
  const { t } = useTranslation("seller");
  const { t: tAuth } = useTranslation("auth");
  const { syncSeller } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // After sign-up: { email, codeSent } while the emailed code is owed.
  const [codeStep, setCodeStep] = useState(null);

  const updateField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (form.name.trim().length < 2) errors.name = t("auth.nameRequired");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      errors.email = t("auth.emailInvalid");
    }
    if (form.password.length < 8) errors.password = t("auth.passwordHint", { min: 8 });
    if (form.confirmPassword !== form.password) {
      errors.confirmPassword = t("auth.passwordsDoNotMatch");
    }
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const result = await registerSeller({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      setCodeStep({
        email: result.email || form.email.trim().toLowerCase(),
        codeSent: result.codeSent !== false,
      });
      toast.success(t("auth.emailCode.sentToast"));
    } catch (err) {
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
        eyebrow={t("auth.eyebrow")}
        title={t("auth.signUpTitle")}
        subtitle={t("auth.signUpSubtitle")}
        compact={embedded}
      />
      <AuthCardPanel>
        {codeStep ? (
          <EmailCodeForm
            email={codeStep.email}
            notice={
              codeStep.codeSent
                ? t("auth.emailCode.sentNotice", { email: codeStep.email })
                : t("auth.emailCode.sendFailedNotice")
            }
            onVerified={(me) => {
              syncSeller(me);
              toast.success(t("auth.accountCreated"));
              if (onSuccess) onSuccess();
              else navigate("/seller/dashboard", { replace: true });
            }}
          />
        ) : (
          <>
        <GoogleButton />
        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <AuthFormError messages={formError} />
          <Input
            label={t("auth.fullName")}
            autoComplete="name"
            required
            value={form.name}
            onChange={updateField("name")}
            error={fieldErrors.name}
          />
          <Input
            label={tAuth("common.email")}
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={updateField("email")}
            error={fieldErrors.email}
          />
          <div className="relative">
            <Input
              label={tAuth("common.password")}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={form.password}
              onChange={updateField("password")}
              error={fieldErrors.password}
              hint={t("auth.passwordHint", { min: 8 })}
              className="pe-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute end-3.5 top-[22px] flex h-11 items-center justify-center text-ash transition-colors hover:text-bone focus:outline-none"
              aria-label={showPassword ? tAuth("common.hidePassword") : tAuth("common.showPassword")}
            >
              {showPassword ? (
                <EyeOffIcon className="h-[18px] w-[18px]" />
              ) : (
                <EyeIcon className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>
          <Input
            label={tAuth("common.confirmPassword")}
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={form.confirmPassword}
            onChange={updateField("confirmPassword")}
            error={fieldErrors.confirmPassword}
          />
          <Button type="submit" variant="primary" className="w-full" loading={submitting}>
            {t("auth.signUp")}
          </Button>
        </form>
          </>
        )}
      </AuthCardPanel>
      <AuthFootnote>
        {t("auth.alreadyHaveAccount")}{" "}
        {onSwitchMode ? (
          <button
            type="button"
            onClick={onSwitchMode}
            className="font-medium text-brass-dark hover:underline"
          >
            {tAuth("common.signIn")}
          </button>
        ) : (
          <Link to="/seller/login" className="font-medium text-brass-dark hover:underline">
            {tAuth("common.signIn")}
          </Link>
        )}
      </AuthFootnote>
    </>
  );

  return embedded ? (
    <div className="w-full">{content}</div>
  ) : (
    <AuthShell>{content}</AuthShell>
  );
}
