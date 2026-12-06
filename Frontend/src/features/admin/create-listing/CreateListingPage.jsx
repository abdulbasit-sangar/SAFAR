import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useNavigate } from "react-router-dom";

import { Button } from "../../../shared/components/Button.jsx";
import { GlobeIcon } from "../../../shared/components/icons.jsx";

import { ImageUploader } from "../../../shared/components/ImageUploader.jsx";
import { ImageCountStatus } from "../../../shared/components/ImageCountStatus.jsx";
import {
  resolveImageLimits,
  countSelectableFiles,
  getPublishStatus,
  getPublishMessages,
} from "../../../shared/utils/imageRules.js";

import { ListingFormSections } from "../listing-form/ListingFormSections.jsx";

import { useToast } from "../../../store/ui/ToastContext.jsx";
import { useAuth } from "../../../store/auth/AuthContext.jsx";
import { areaPath } from "../../../shared/utils/areaPath.js";

import { useCarOptions } from "../../../shared/hooks/useCarOptions.js";
import { useDraftForm } from "../../../shared/hooks/useDraftForm.js";
import { useDraftImages } from "../../../shared/hooks/useDraftImages.js";

import {
  validateCarForm,
  hasErrors,
} from "../../../shared/utils/validators.js";

import { parseApiError } from "../../../services/api/client.js";

import {
  createCar,
  fetchExpenseConfig,
  waitForCreationStatus,
} from "../../../services/cars/carsApi.js";
import { LOCATION_USA_AUCTION } from "../../../shared/constants/locations.js";
import {
  EMPTY_EXPENSES,
  computeBuyerFee,
  computeExpenseTotals,
} from "../../../shared/utils/expenseTotals.js";

const INITIAL_FORM = {
  title: "",
  brand: "",
  model: "",
  year: "",
  price: "",
  currency: "USD",
  province: "Herat",
  city: "",
  mileage: "",
  mileageUnit: "km",
  fuelType: "",
  bodyType: "",
  transmission: "",
  condition: "",
  engineCC: "",
  color: "",
  vin: "",
  sellerPhone: "",
  sellerWhatsapp: "",
  sellerLocation: "",
  description: "",
  importedDate: "",
  saleTime: "",
  lotNumber: "",
  directLink: "",
  titleType: "",
  engineType: "",
  interiorColor: "",
  address: "",
  auctionProvider: "",
  expenses: EMPTY_EXPENSES(),
  features: [],
};

export default function CreateListingPage() {
  const { t } = useTranslation("admin");
  const navigate = useNavigate();
  const toast = useToast();
  const { admin } = useAuth();
  const {
    options,
    loading: optionsLoading,
    error: optionsError,
    refetch: refetchOptions,
  } = useCarOptions();

  // Draft persistence: everything typed is saved to sessionStorage under a
  // per-user key, and selected images are saved to IndexedDB under a
  // per-user key, so leaving the page (menu, dashboard, refresh) and coming
  // back restores the fields AND the photos for both managers and
  // superadmins. A manager and a superadmin on the same device never see
  // each other's drafts.
  const userKey = admin?.id ?? admin?._id ?? admin?.role;
  const [form, setForm, clearDraft] = useDraftForm(INITIAL_FORM, userKey);
  const [images, setImages, clearImages] = useDraftImages(userKey);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const creationRequestId = useRef(crypto.randomUUID());

  // Whether the admin has typed a price by hand (create mode only). Kept
  // in sessionStorage under a per-user key like the draft, so a restored
  // draft keeps it — an auto-filled price must never come back after the
  // admin deliberately changed it.
  const priceTouchedKey = userKey
    ? `safar:create-listing-price-touched:${userKey}`
    : null;
  const [priceTouched, setPriceTouched] = useState(() => {
    if (!priceTouchedKey) return false;
    try {
      return sessionStorage.getItem(priceTouchedKey) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!priceTouchedKey) return;
    try {
      setPriceTouched(sessionStorage.getItem(priceTouchedKey) === "1");
    } catch {
      // Storage unavailable — the form still works in memory.
    }
  }, [priceTouchedKey]);
  useEffect(() => {
    if (!priceTouchedKey) return;
    try {
      if (priceTouched) sessionStorage.setItem(priceTouchedKey, "1");
      else sessionStorage.removeItem(priceTouchedKey);
    } catch {
      // Storage unavailable — the form still works in memory.
    }
  }, [priceTouched, priceTouchedKey]);

  // USA Auction Cars: fetch the editable expense defaults once, the first
  // time the location becomes USA. Only fields still at 0/empty are
  // filled — anything the admin already typed is never overwritten — and
  // the buyer fee is derived from the current winning bid only while the
  // fee itself is still 0. A failed fetch leaves zeros; the form still
  // works.
  const expenseConfigAppliedRef = useRef(false);
  useEffect(() => {
    if (form.province !== LOCATION_USA_AUCTION) return;
    if (expenseConfigAppliedRef.current) return;
    expenseConfigAppliedRef.current = true;
    let cancelled = false;
    fetchExpenseConfig()
      .then((config) => {
        if (cancelled || !config?.defaults) return;
        setForm((prev) => {
          if (prev.province !== LOCATION_USA_AUCTION) return prev;
          const nextExpenses = { ...(prev.expenses ?? {}) };
          for (const [group, fields] of Object.entries(config.defaults)) {
            if (!fields || typeof fields !== "object") continue;
            const groupNext = { ...(nextExpenses[group] ?? {}) };
            for (const [field, value] of Object.entries(fields)) {
              const current = Number(groupNext[field]) || 0;
              if (current === 0 && Number(value) > 0) {
                groupNext[field] = Number(value);
              }
            }
            nextExpenses[group] = groupNext;
          }
          const bid = Number(nextExpenses.copart?.winningBidPrice) || 0;
          if (bid > 0 && (Number(nextExpenses.copart?.buyerFee) || 0) === 0) {
            nextExpenses.copart = {
              ...nextExpenses.copart,
              buyerFee: computeBuyerFee(bid, config.buyerFeeRule),
            };
          }
          return { ...prev, expenses: nextExpenses };
        });
      })
      .catch(() => {
        // Expense defaults are a convenience, not a requirement.
      });
    return () => {
      cancelled = true;
    };
    // setForm is a stable setter; the effect intentionally re-runs only
    // when the location changes.
  }, [form.province, setForm]);

  // USA Auction Cars: keep the price in step with the estimated total
  // until the admin edits the price by hand. Leaving USA never touches
  // the price.
  useEffect(() => {
    if (form.province !== LOCATION_USA_AUCTION || priceTouched) return;
    const total = computeExpenseTotals(form.expenses ?? {}).totalEstimatedCost;
    // No early return on a zero total: the price input is hidden for USA
    // cars, so the price must mirror the total even when it is 0 —
    // otherwise a zero-total USA car could never be created (an empty
    // price fails validation and is never sent).
    const totalString = String(total);
    setForm((prev) =>
      prev.price === totalString ? prev : { ...prev, price: totalString },
    );
  }, [form.province, form.expenses, priceTouched, setForm]);

  // Creating a listing publishes it, so it needs the minimum number of
  // images. Only real, non-empty selected files count; the backend re-checks
  // everything after the upload and is the final authority.
  const imageLimits = resolveImageLimits(options?.imageLimits);
  const publishStatus = getPublishStatus(
    countSelectableFiles(images),
    imageLimits,
  );
  const publishText = getPublishMessages(t, publishStatus);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const errors = validateCarForm(form);

    setFieldErrors(errors);
    setFormError(null);

    if (hasErrors(errors)) {
      toast.error(t("create.fixFields"));
      return;
    }

    if (!publishStatus.canPublish) {
      // Also covers keyboard submission, which a disabled button alone
      // would not explain.
      setFormError([publishText.requirementMessage, publishText.missingMessage]);
      toast.error(publishText.requirementMessage);
      return;
    }

    setSubmitting(true);

    try {
      const car = await createCar(form, images, creationRequestId.current);

      clearDraft();
      clearImages();
      setPriceTouched(false);
      toast.success(t("create.success", { title: car.title }));

      navigate(areaPath(admin?.role, "/listings"));
    } catch (err) {
      if (!err?.response) {
        try {
          const statusCar = await waitForCreationStatus(
            creationRequestId.current,
          );
          clearDraft();
          clearImages();
          setPriceTouched(false);
          toast.success(t("create.success", { title: statusCar.title }));
          navigate(areaPath(admin?.role, "/listings"));
          return;
        } catch {
          // The original network error remains the actionable result.
        }
      }
      // Rotate the idempotency key so a *changed* resubmission isn't judged
      // against this failed attempt's request hash (see listingCreation
      // .service.js beginListingCreation — same key + different data = 409).
      creationRequestId.current = crypto.randomUUID();

      const parsed = parseApiError(err);

      setFormError(parsed.errors.length ? parsed.errors : [parsed.message]);

      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddUsaAuctionCar = () => {
    // The identical state transition the Location dropdown performs when
    // USA Auction Cars is picked: set the province and clear its error.
    setForm((prev) => ({ ...prev, province: LOCATION_USA_AUCTION }));
    setFieldErrors((prev) => ({ ...prev, province: undefined }));
  };

  const handleCancel = () => {
    // Cancel means "discard this listing", so the draft goes with it.
    clearDraft();
    clearImages();
    setPriceTouched(false);
    navigate(areaPath(admin?.role, "/listings"));
  };

  return (
    <div className="container-page py-8 sm:py-10 max-w-3xl">
      <p className="font-mono text-xs text-brass uppercase tracking-widest mb-2">
        {t("create.eyebrow")}
      </p>

      <h1 className="font-display text-4xl font-semibold text-bone mb-8">
        {t("create.title")}
      </h1>

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {form.province !== LOCATION_USA_AUCTION && (
          <div className="flex">
            <Button type="button" variant="secondary" size="sm" onClick={handleAddUsaAuctionCar}>
              <GlobeIcon className="h-4 w-4" />
              {t("create.addUsaAuctionCar")}
            </Button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="bg-danger/8 border border-danger/25 rounded-xl px-4 py-3 space-y-1"
          >
            {formError.map((msg, i) => (
              <p key={i} className="text-danger text-sm">
                {msg}
              </p>
            ))}
          </div>
        )}

        {optionsError && (
          <div
            role="alert"
            className="bg-danger/8 border border-danger/25 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
          >
            <p className="text-danger text-sm">
              {t("create.optionsError")}
            </p>
            <button
              type="button"
              onClick={refetchOptions}
              className="text-danger text-sm font-semibold underline shrink-0"
            >
              {t("create.retry")}
            </button>
          </div>
        )}

        <ListingFormSections
          form={form}
          setForm={setForm}
          fieldErrors={fieldErrors}
          setFieldErrors={setFieldErrors}
          options={options}
          optionsLoading={optionsLoading}
          onPriceManualEdit={() => setPriceTouched(true)}
        />

        {/* ==================== IMAGES ==================== */}

        <section className="glass-panel rounded-premium-lg p-5 sm:p-6">
          <ImageUploader
            files={images}
            onChange={setImages}
            limits={imageLimits}
          />
          <ImageCountStatus
            id="image-requirement"
            className="mt-4"
            count={publishStatus.count}
            limits={imageLimits}
            needsPublish
          />
        </section>

        {/* ==================== ACTIONS ==================== */}

        <div className="flex gap-3 pt-2">
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={!publishStatus.canPublish}
            aria-describedby="image-requirement"
          >
            {t("create.publish")}
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={handleCancel}
          >
            {t("create.cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}
