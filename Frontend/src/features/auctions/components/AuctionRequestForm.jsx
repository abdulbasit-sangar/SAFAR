import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, Select } from "../../../shared/components/Input.jsx";
import { Button } from "../../../shared/components/Button.jsx";
import { parseApiError } from "../../../services/api/client.js";
import { submitAuctionRequest } from "../../../services/auctions/auctionsApi.js";
import { dollarsToCents } from "../utils/auctionMoney.js";

// Guest request form   no account needed. The three acknowledgements are
// mandatory (backend enforces them too). A crypto.randomUUID() idempotency
// key + double-submit guard make a retried submit return the existing
// request instead of a duplicate. Input is preserved on error.
export const AuctionRequestForm = ({ vehicleId }) => {
  const { t } = useTranslation("auction");
  const [form, setForm] = useState({
    customerName: "",
    phone: "",
    email: "",
    contactMethod: "phone",
    maxBid: "",
    budget: "",
    message: "",
    estimateUnderstood: false,
    noBidOnSubmit: false,
    contactConsent: false,
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null); // "success" | "duplicate"
  const [serverError, setServerError] = useState(null);

  const set = (key) => (e) => {
    const value =
      e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const nextErrors = {};
    if (!form.customerName.trim()) nextErrors.customerName = t("request.name");
    if (!form.phone.trim()) nextErrors.phone = t("request.phone");
    if (
      !form.estimateUnderstood ||
      !form.noBidOnSubmit ||
      !form.contactConsent
    ) {
      nextErrors.ack = t("request.ackConsent");
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    setServerError(null);
    try {
      const payload = {
        customerName: form.customerName.trim(),
        phone: form.phone.trim(),
        ...(form.email.trim() ? { email: form.email.trim() } : {}),
        contactMethod: form.contactMethod,
        ...(dollarsToCents(form.maxBid) !== null
          ? { maxBidCents: dollarsToCents(form.maxBid) }
          : {}),
        ...(dollarsToCents(form.budget) !== null
          ? { budgetCents: dollarsToCents(form.budget) }
          : {}),
        ...(form.message.trim() ? { message: form.message.trim() } : {}),
        acknowledgements: {
          estimateUnderstood: true,
          noBidOnSubmit: true,
          contactConsent: true,
        },
      };
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      const result = await submitAuctionRequest(
        vehicleId,
        payload,
        idempotencyKey,
      );
      setDone(result?.replay ? "duplicate" : "success");
    } catch (error) {
      setServerError(parseApiError(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div
        className="rounded-premium-lg border border-card bg-card p-5 text-center shadow-card"
        role="status"
      >
        <h3 className="font-display text-lg font-semibold text-bone">
          {done === "duplicate"
            ? t("request.duplicateTitle")
            : t("request.successTitle")}
        </h3>
        <p className="mt-2 text-sm text-ash">
          {done === "duplicate"
            ? t("request.duplicateText")
            : t("request.successText")}
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-premium-lg border border-card bg-card p-5 shadow-card"
    >
      <h3 className="font-display text-lg font-semibold text-bone">
        {t("request.title")}
      </h3>
      <p className="mt-1 text-sm text-ash">{t("request.subtitle")}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Input
          label={t("request.name")}
          required
          value={form.customerName}
          onChange={set("customerName")}
          error={errors.customerName}
        />
        <Input
          label={t("request.phone")}
          type="tel"
          required
          value={form.phone}
          onChange={set("phone")}
          error={errors.phone}
        />
        <Input
          label={t("request.email")}
          type="email"
          value={form.email}
          onChange={set("email")}
        />
        <Select
          label={t("request.contactMethod")}
          value={form.contactMethod}
          onChange={set("contactMethod")}
        >
          <option value="phone">{t("request.contactPhone")}</option>
          <option value="whatsapp">{t("request.contactWhatsapp")}</option>
          <option value="email">{t("request.contactEmail")}</option>
        </Select>
        <Input
          label={t("request.maxBid")}
          type="number"
          min="0"
          value={form.maxBid}
          onChange={set("maxBid")}
        />
        <Input
          label={t("request.budget")}
          type="number"
          min="0"
          value={form.budget}
          onChange={set("budget")}
        />
        <div className="sm:col-span-2">
          <label className="field-label" htmlFor="auction-request-message">
            {t("request.message")}
          </label>
          <textarea
            id="auction-request-message"
            value={form.message}
            onChange={set("message")}
            rows={3}
            className="w-full rounded-xl border border-card bg-white/70 px-3.5 py-2.5 text-sm text-bone backdrop-blur-sm focus:border-brass focus:outline-none focus:ring-2 focus:ring-brass/20"
          />
        </div>
      </div>
      <fieldset className="mt-4 space-y-2">
        {[
          ["estimateUnderstood", "ackEstimate"],
          ["noBidOnSubmit", "ackNoBid"],
          ["contactConsent", "ackConsent"],
        ].map(([key, labelKey]) => (
          <label key={key} className="flex items-start gap-2 text-sm text-bone">
            <input
              type="checkbox"
              checked={form[key]}
              onChange={set(key)}
              className="mt-0.5 h-4 w-4 accent-[#2563EB]"
            />
            <span>{t(`request.${labelKey}`)}</span>
          </label>
        ))}
      </fieldset>
      {errors.ack && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {errors.ack}
        </p>
      )}
      {serverError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {serverError.message}
          {serverError.errors?.length
            ? `   ${serverError.errors.join("; ")}`
            : ""}
        </p>
      )}
      <Button type="submit" loading={submitting} className="mt-4 w-full">
        {submitting ? t("request.submitting") : t("request.submit")}
      </Button>
      <p className="mt-3 text-xs text-ash">{t("noBidNote")}</p>
    </form>
  );
};
