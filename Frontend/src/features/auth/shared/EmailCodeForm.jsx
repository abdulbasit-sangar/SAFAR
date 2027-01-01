import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../shared/components/Button.jsx";
import { AuthFormError } from "./AuthCard.jsx";
import {
  verifySellerEmail,
  resendSellerEmailCode,
} from "../../../services/auth/authApi.js";
import { parseApiError } from "../../../services/api/client.js";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

// Six-box email code entry: typing advances, backspace goes back, and
// pasting the whole code from the email fills every box and verifies.
// On success the backend has issued the dashboard session; onVerified
// receives the seller profile.
export const EmailCodeForm = ({ email, onVerified, notice }) => {
  const { t } = useTranslation("seller");
  const [digits, setDigits] = useState(Array(CODE_LENGTH).fill(""));
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(notice || null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const inputs = useRef([]);

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const verify = useCallback(
    async (code) => {
      if (code.length !== CODE_LENGTH || submitting) return;
      setSubmitting(true);
      setError(null);
      try {
        const me = await verifySellerEmail({ email, code });
        onVerified(me);
      } catch (err) {
        const parsed = parseApiError(err);
        setError([parsed.message]);
        setDigits(Array(CODE_LENGTH).fill(""));
        inputs.current[0]?.focus();
      } finally {
        setSubmitting(false);
      }
    },
    [email, onVerified, submitting],
  );

  const applyDigits = (next) => {
    setDigits(next);
    const code = next.join("");
    if (code.length === CODE_LENGTH && next.every(Boolean)) verify(code);
  };

  const handleChange = (index) => (event) => {
    const value = event.target.value.replace(/\D/g, "");
    if (!value) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }
    // One box may receive several digits (paste / autofill).
    const next = [...digits];
    value
      .slice(0, CODE_LENGTH - index)
      .split("")
      .forEach((digit, offset) => {
        next[index + offset] = digit;
      });
    applyDigits(next);
    const focusIndex = Math.min(index + value.length, CODE_LENGTH - 1);
    inputs.current[focusIndex]?.focus();
  };

  const handleKeyDown = (index) => (event) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (event) => {
    const text = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!text) return;
    event.preventDefault();
    const next = Array(CODE_LENGTH).fill("");
    text
      .slice(0, CODE_LENGTH)
      .split("")
      .forEach((digit, index) => {
        next[index] = digit;
      });
    applyDigits(next);
    inputs.current[Math.min(text.length, CODE_LENGTH - 1)]?.focus();
  };

  const handleResend = async () => {
    if (countdown > 0 || resending) return;
    setResending(true);
    setError(null);
    try {
      await resendSellerEmailCode({ email });
      setInfo(t("auth.emailCode.resent"));
      setCountdown(RESEND_SECONDS);
      setDigits(Array(CODE_LENGTH).fill(""));
      inputs.current[0]?.focus();
    } catch (err) {
      setError([parseApiError(err).message]);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="text-center">
        <h2 className="text-base font-semibold leading-snug text-bone">
          {t("auth.emailCode.title")}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-ash">
          {t("auth.emailCode.subtitle", { email })}
        </p>
      </div>

      <AuthFormError messages={error} />
      {info && !error && (
        <p
          role="status"
          className="rounded-md border border-signal/30 bg-signal/10 px-3 py-2.5 text-xs leading-relaxed font-medium text-bone"
        >
          {info}
        </p>
      )}

      <div
        className="flex justify-center gap-2"
        dir="ltr"
        onPaste={handlePaste}
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              inputs.current[index] = element;
            }}
            value={digit}
            onChange={handleChange(index)}
            onKeyDown={handleKeyDown(index)}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            aria-label={t("auth.emailCode.digitLabel", { index: index + 1 })}
            className="h-11 w-10 rounded-md border border-steel bg-graphite-950 text-center text-lg font-bold text-bone focus:border-brass focus:outline-none focus:ring-2 focus:ring-brass/20"
          />
        ))}
      </div>

      <Button
        type="button"
        variant="primary"
        size="auth"
        className="w-full"
        loading={submitting}
        disabled={digits.some((digit) => !digit)}
        onClick={() => verify(digits.join(""))}
      >
        {t("auth.emailCode.verify")}
      </Button>

      <p className="text-center text-xs leading-relaxed text-ash">
        {t("auth.emailCode.noCode")}{" "}
        <button
          type="button"
          onClick={handleResend}
          disabled={countdown > 0 || resending}
          className="font-medium text-brass-dark hover:underline disabled:cursor-not-allowed disabled:opacity-60"
        >
          {countdown > 0
            ? t("auth.emailCode.resendIn", { seconds: countdown })
            : t("auth.emailCode.resend")}
        </button>
      </p>
    </div>
  );
};
