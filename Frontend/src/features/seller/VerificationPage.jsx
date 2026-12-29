import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../store/auth/AuthContext.jsx";
import { useToast } from "../../store/ui/ToastContext.jsx";
import { Input, Select, Textarea } from "../../shared/components/Input.jsx";
import { Button } from "../../shared/components/Button.jsx";
import { AuthFormError } from "../auth/shared/AuthCard.jsx";
import { submitSellerVerification } from "../../services/auth/authApi.js";
import { parseApiError } from "../../services/api/client.js";
import {
  AlertIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  ShieldIcon,
} from "../../shared/components/icons.jsx";

// Seller verification: complete profile -> admin review -> verified.
// Shown directly when an unverified seller clicks Create Listing
// (requiredMessage), and from the dashboard banner / profile.
export default function VerificationPage({ requiredMessage = false }) {
  const { t } = useTranslation("seller");
  const { admin, syncSeller } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const status = admin?.verificationStatus || "unverified";

  const [form, setForm] = useState({
    username: admin?.username || "",
    phone: admin?.phone || "",
    address: admin?.address || "",
    city: admin?.city || "",
    province: admin?.province || "",
    sellerType: admin?.sellerType || "individual",
    businessName: admin?.businessName || "",
    businessDetails: admin?.businessDetails || "",
  });
  const [documents, setDocuments] = useState([]);
  const [reviewing, setReviewing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const updateField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const errors = {};
    if (form.username.trim().length < 2)
      errors.username = t("verification.fullNameRequired");
    if (!/^\+?[0-9\s\-()]{7,20}$/.test(form.phone.trim())) {
      errors.phone = t("verification.phoneInvalid");
    }
    if (form.address.trim().length < 5)
      errors.address = t("verification.addressRequired");
    if (!form.city.trim()) errors.city = t("verification.cityRequired");
    if (!form.province.trim())
      errors.province = t("verification.provinceRequired");
    if (form.sellerType === "dealer" && !form.businessName.trim()) {
      errors.businessName = t("verification.businessNameRequired");
    }
    return errors;
  };

  const handleReview = (e) => {
    e.preventDefault();
    const errors = validate();
    setFieldErrors(errors);
    if (!Object.keys(errors).length) setReviewing(true);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await submitSellerVerification(form, documents);
      syncSeller(updated);
      toast.success(t("verification.submittedToast"));
      navigate("/seller/dashboard", { replace: true });
    } catch (err) {
      const parsed = parseApiError(err);
      setFormError(parsed.errors.length ? parsed.errors : [parsed.message]);
      setReviewing(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "verified") {
    return (
      <div className="container-page py-8 sm:py-10">
        <div className="mx-auto max-w-2xl rounded-premium-lg border border-signal/30 bg-signal/10 p-6 text-center">
          <CheckCircleIcon
            className="mx-auto h-10 w-10 text-signal-dark"
            aria-hidden="true"
          />
          <h1 className="mt-3 font-display text-2xl font-semibold text-bone">
            {t("verification.verifiedBadge")}
          </h1>
          <p className="mt-2 text-sm text-ash">
            {t("verification.verifiedNote")}
          </p>
          <Link
            to="/seller/listings/create"
            className="mt-5 inline-flex rounded-xl bg-brass px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-dark"
          >
            {t("nav.createListing")}
          </Link>
        </div>
      </div>
    );
  }

  if (status === "pending") {
    return (
      <div className="container-page py-8 sm:py-10">
        <div className="mx-auto max-w-2xl rounded-premium-lg border border-amber-300/60 bg-amber-50 p-6 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
          <ClipboardCheckIcon
            className="mx-auto h-10 w-10 text-amber-600"
            aria-hidden="true"
          />
          <h1 className="mt-3 font-display text-2xl font-semibold text-bone">
            {t("verification.pendingTitle")}
          </h1>
          <p className="mt-2 text-sm text-ash">
            {t("verification.pendingMessage")}
          </p>
        </div>
      </div>
    );
  }

  const reviewRows = [
    [t("verification.fullName"), form.username],
    [t("verification.phone"), form.phone],
    [t("verification.address"), form.address],
    [t("verification.city"), form.city],
    [t("verification.province"), form.province],
    [
      t("verification.sellerType"),
      form.sellerType === "dealer"
        ? t("verification.dealer")
        : t("verification.individual"),
    ],
    ...(form.sellerType === "dealer"
      ? [
          [t("verification.businessName"), form.businessName],
          [t("verification.businessDetails"), form.businessDetails],
        ]
      : []),
    [
      t("verification.documents"),
      documents.length
        ? documents.map((d) => d.name).join(", ")
        : t("verification.noDocuments"),
    ],
  ];

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-brass">
          {t("verification.eyebrow")}
        </p>
        <h1 className="mb-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
          {t("verification.title")}
        </h1>
        <p className="mb-6 text-sm text-ash">{t("verification.subtitle")}</p>

        {(requiredMessage ||
          status === "rejected" ||
          status === "needs_info") && (
          <div
            className="mb-6 flex gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10"
            role="alert"
          >
            <AlertIcon
              className="h-5 w-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-bone">
              {status === "rejected"
                ? t("verification.rejectedMessage", {
                    reason: admin?.verificationDecisionReason || "",
                  })
                : status === "needs_info"
                  ? t("verification.needsInfoMessage", {
                      reason: admin?.verificationDecisionReason || "",
                    })
                  : t("verification.requiredMessage")}
            </p>
          </div>
        )}

        {reviewing ? (
          <div className="rounded-premium-lg border border-card bg-card p-5 shadow-card sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-semibold text-bone">
              <ShieldIcon className="h-5 w-5 text-brass" aria-hidden="true" />
              {t("verification.reviewTitle")}
            </h2>
            <AuthFormError messages={formError} />
            <dl className="divide-y divide-card">
              {reviewRows.map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between"
                >
                  <dt className="text-xs uppercase tracking-wider text-ash">
                    {label}
                  </dt>
                  <dd className="text-sm font-medium text-bone sm:text-end">
                    {value || " "}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setReviewing(false)}
              >
                {t("verification.editDetails")}
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                loading={submitting}
                onClick={handleSubmit}
              >
                {t("verification.submit")}
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleReview}
            noValidate
            className="space-y-4 rounded-premium-lg border border-card bg-card p-5 shadow-card sm:p-6"
          >
            <AuthFormError messages={formError} />
            <Input
              label={t("verification.fullName")}
              required
              value={form.username}
              onChange={updateField("username")}
              error={fieldErrors.username}
              autoComplete="name"
            />
            <Input
              label={t("verification.phone")}
              type="tel"
              required
              value={form.phone}
              onChange={updateField("phone")}
              error={fieldErrors.phone}
              autoComplete="tel"
              placeholder="+93 ..."
            />
            <Input
              label={t("verification.address")}
              required
              value={form.address}
              onChange={updateField("address")}
              error={fieldErrors.address}
              autoComplete="street-address"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("verification.city")}
                required
                value={form.city}
                onChange={updateField("city")}
                error={fieldErrors.city}
              />
              <Input
                label={t("verification.province")}
                required
                value={form.province}
                onChange={updateField("province")}
                error={fieldErrors.province}
              />
            </div>
            <Select
              label={t("verification.sellerType")}
              required
              value={form.sellerType}
              onChange={updateField("sellerType")}
            >
              <option value="individual">{t("verification.individual")}</option>
              <option value="dealer">{t("verification.dealer")}</option>
            </Select>
            {form.sellerType === "dealer" && (
              <>
                <Input
                  label={t("verification.businessName")}
                  required
                  value={form.businessName}
                  onChange={updateField("businessName")}
                  error={fieldErrors.businessName}
                />
                <Textarea
                  label={t("verification.businessDetails")}
                  value={form.businessDetails}
                  onChange={updateField("businessDetails")}
                  rows={3}
                />
              </>
            )}
            <div>
              <label htmlFor="seller-documents" className="field-label">
                {t("verification.documents")}
              </label>
              <input
                id="seller-documents"
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) =>
                  setDocuments(Array.from(e.target.files || []).slice(0, 3))
                }
                className="w-full rounded-xl border border-card bg-white/70 px-3.5 py-2.5 text-sm text-bone file:me-3 file:rounded-lg file:border-0 file:bg-brass file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white"
              />
              <p className="mt-1.5 text-xs text-ash">
                {t("verification.documentsHint")}
              </p>
              {documents.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-ash">
                  {documents.map((d) => (
                    <li key={d.name}>{d.name}</li>
                  ))}
                </ul>
              )}
            </div>
            <Button type="submit" variant="primary" className="w-full">
              {t("verification.reviewAndSubmit")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
