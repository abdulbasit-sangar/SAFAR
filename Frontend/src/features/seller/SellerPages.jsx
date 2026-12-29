import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../store/auth/AuthContext.jsx";
import { useToast } from "../../store/ui/ToastContext.jsx";
import { useAsyncData } from "../../shared/hooks/useAsyncData.js";
import { Input, Select, Textarea } from "../../shared/components/Input.jsx";
import { Button } from "../../shared/components/Button.jsx";
import { Badge } from "../../shared/components/Badge.jsx";
import { EmptyState } from "../../shared/components/EmptyState.jsx";
import { ErrorState } from "../../shared/components/ErrorState.jsx";
import { Skeleton } from "../../shared/components/Skeleton.jsx";
import { AuthFormError } from "../auth/shared/AuthCard.jsx";
import { VerifiedBadge } from "./VerificationBanner.jsx";
import {
  updateSellerProfile,
  fetchNotifications,
  markNotificationsRead,
  setSellerPassword,
  changePassword,
} from "../../services/auth/authApi.js";
import { parseApiError } from "../../services/api/client.js";
import { formatDateTime } from "../../shared/utils/format.js";
import {
  AwardIcon,
  BanknoteIcon,
  CheckCircleIcon,
  CommentIcon,
  ShieldIcon,
  UserIcon,
} from "../../shared/components/icons.jsx";

const PageShell = ({ eyebrow, title, subtitle, children }) => (
  <div className="container-page py-8 sm:py-10">
    <p className="mb-2 font-mono text-xs uppercase tracking-widest text-brass">
      {eyebrow}
    </p>
    <h1 className="mb-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
      {title}
    </h1>
    {subtitle && <p className="mb-8 text-sm text-ash">{subtitle}</p>}
    {children}
  </div>
);

const statusVariant = (status) =>
  status === "verified" ? "signal" : status === "pending" ? "brass" : "danger";

// ─── My Profile ────────────────────────────────────────────────────────
export const SellerProfilePage = () => {
  const { t } = useTranslation("seller");
  const { admin, syncSeller } = useAuth();
  const toast = useToast();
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
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const updated = await updateSellerProfile(form);
      syncSeller(updated);
      toast.success(t("profile.saved"));
    } catch (err) {
      setFormError([parseApiError(err).message]);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell
      eyebrow={t("profile.eyebrow")}
      title={t("profile.title")}
      subtitle={t("profile.subtitle")}
    >
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center gap-4 rounded-premium-lg border border-card bg-card p-5 shadow-card">
          {admin?.avatarUrl ? (
            <img
              src={admin.avatarUrl}
              alt=""
              className="h-16 w-16 rounded-2xl object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brass/15 text-xl font-bold text-brass-dark"
              aria-hidden="true"
            >
              {(admin?.username || "S").trim().charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-display text-xl font-semibold text-bone">
              {admin?.username}
              <VerifiedBadge status={admin?.verificationStatus} />
            </p>
            <p className="ltr-isolate truncate text-sm text-ash">
              {admin?.email}
            </p>
            <Badge
              variant={statusVariant(admin?.verificationStatus)}
              className="mt-2"
            >
              {t(
                `verification.status.${admin?.verificationStatus || "unverified"}`,
              )}
            </Badge>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-premium-lg border border-card bg-card p-5 shadow-card sm:p-6"
        >
          <AuthFormError messages={formError} />
          <Input
            label={t("verification.fullName")}
            value={form.username}
            onChange={updateField("username")}
          />
          <Input
            label={t("verification.phone")}
            type="tel"
            value={form.phone}
            onChange={updateField("phone")}
          />
          <Input
            label={t("verification.address")}
            value={form.address}
            onChange={updateField("address")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={t("verification.city")}
              value={form.city}
              onChange={updateField("city")}
            />
            <Input
              label={t("verification.province")}
              value={form.province}
              onChange={updateField("province")}
            />
          </div>
          <Select
            label={t("verification.sellerType")}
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
                value={form.businessName}
                onChange={updateField("businessName")}
              />
              <Textarea
                label={t("verification.businessDetails")}
                value={form.businessDetails}
                onChange={updateField("businessDetails")}
                rows={3}
              />
            </>
          )}
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            loading={submitting}
          >
            {t("profile.save")}
          </Button>
          {admin?.verificationStatus !== "verified" && (
            <Link
              to="/seller/verification"
              className="block text-center text-sm font-semibold text-brass-dark hover:underline"
            >
              {t("verification.completeProfile")}
            </Link>
          )}
        </form>
      </div>
    </PageShell>
  );
};

// ─── Membership (separate from verification; no fake checkout) ─────────
export const SellerMembershipPage = () => {
  const { t } = useTranslation("seller");
  const { admin } = useAuth();
  return (
    <PageShell
      eyebrow={t("membership.eyebrow")}
      title={t("membership.title")}
      subtitle={t("membership.subtitle")}
    >
      <div className="mx-auto max-w-2xl rounded-premium-lg border border-card bg-card p-6 shadow-card">
        <AwardIcon className="h-10 w-10 text-brass" aria-hidden="true" />
        <h2 className="mt-3 font-display text-2xl font-semibold text-bone">
          {t("membership.noPlanTitle")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ash">
          {t("membership.noPlanDescription")}
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-bone">
          <ShieldIcon className="h-4 w-4 text-brass" aria-hidden="true" />
          {t("membership.verificationSeparate", {
            status: t(
              `verification.status.${admin?.verificationStatus || "unverified"}`,
            ),
          })}
        </p>
        <a
          href="https://wa.me/93770957493"
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex rounded-xl bg-brass px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-dark"
        >
          {t("membership.contact")}
        </a>
      </div>
    </PageShell>
  );
};

// ─── Payments (honest empty state   no payment system exists yet) ──────
export const SellerPaymentsPage = () => {
  const { t } = useTranslation("seller");
  return (
    <PageShell
      eyebrow={t("payments.eyebrow")}
      title={t("payments.title")}
      subtitle={t("payments.subtitle")}
    >
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<BanknoteIcon className="h-8 w-8" aria-hidden="true" />}
          title={t("payments.emptyTitle")}
          description={t("payments.emptyDescription")}
        />
      </div>
    </PageShell>
  );
};

// ─── Notifications ─────────────────────────────────────────────────────
export const SellerNotificationsPage = () => {
  const { t } = useTranslation("seller");
  const toast = useToast();
  const { data, loading, error, refetch } = useAsyncData(
    fetchNotifications,
    [],
  );
  const [local, setLocal] = useState(null);
  const notifications = local?.notifications ?? data?.notifications ?? [];
  const unread = notifications.filter((n) => !n.isRead).length;

  const markAll = async () => {
    try {
      const result = await markNotificationsRead();
      setLocal(result);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  return (
    <PageShell
      eyebrow={t("notifications.eyebrow")}
      title={t("notifications.title")}
      subtitle={t("notifications.subtitle")}
    >
      <div className="mx-auto max-w-2xl">
        {unread > 0 && (
          <div className="mb-4 flex justify-end">
            <Button variant="secondary" size="admin" onClick={markAll}>
              {t("notifications.markAllRead")}
            </Button>
          </div>
        )}
        {error ? (
          <ErrorState onRetry={refetch} />
        ) : loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : notifications.length ? (
          <ul className="space-y-3">
            {notifications.map((n) => (
              <li
                key={n._id}
                className={`rounded-premium-lg border border-card bg-card p-4 shadow-card ${n.isRead ? "opacity-75" : ""}`}
              >
                <p className="flex items-start gap-2 font-semibold text-bone">
                  <CommentIcon
                    className="mt-0.5 h-4 w-4 shrink-0 text-brass"
                    aria-hidden="true"
                  />
                  {n.title}
                  {!n.isRead && (
                    <span className="ms-auto shrink-0 rounded-full bg-brass px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                      {t("notifications.new")}
                    </span>
                  )}
                </p>
                <p className="mt-1 ps-6 text-sm text-ash">{n.message}</p>
                <p className="mt-2 ps-6 text-xs text-ash">
                  {formatDateTime(n.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {n.link && (
                    <>
                      {" · "}
                      <Link
                        to={n.link}
                        className="font-semibold text-brass-dark hover:underline"
                      >
                        {t("notifications.open")}
                      </Link>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t("notifications.emptyTitle")}
            description={t("notifications.emptyDescription")}
          />
        )}
      </div>
    </PageShell>
  );
};

// ─── Account Settings ──────────────────────────────────────────────────
export const SellerSettingsPage = () => {
  const { t } = useTranslation("seller");
  const { admin, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const hasPassword = admin?.hasPassword !== false;
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.newPassword.length < 8) {
      setFormError([t("auth.passwordHint", { min: 8 })]);
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setFormError([t("auth.passwordsDoNotMatch")]);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      if (hasPassword) {
        await changePassword(form);
      } else {
        await setSellerPassword(form);
      }
      toast.success(t("settings.passwordChanged"));
      await logout().catch(() => {});
      navigate("/?auth=signin", { replace: true });
    } catch (err) {
      setFormError([parseApiError(err).message]);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell
      eyebrow={t("settings.eyebrow")}
      title={t("settings.title")}
      subtitle={t("settings.subtitle")}
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-premium-lg border border-card bg-card p-5 shadow-card sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-semibold text-bone">
            <UserIcon className="h-5 w-5 text-brass" aria-hidden="true" />
            {t("settings.account")}
          </h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-ash">{t("settings.name")}</dt>
              <dd className="font-medium text-bone">{admin?.username}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ash">{t("settings.email")}</dt>
              <dd className="ltr-isolate font-medium text-bone">
                {admin?.email}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ash">{t("settings.signInMethods")}</dt>
              <dd className="font-medium text-bone">
                {(admin?.authProviders || ["password"])
                  .map((p) =>
                    p === "google" ? "Google" : t("settings.emailPassword"),
                  )
                  .join(" · ")}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ash">{t("settings.verification")}</dt>
              <dd>
                <Badge variant={statusVariant(admin?.verificationStatus)}>
                  {t(
                    `verification.status.${admin?.verificationStatus || "unverified"}`,
                  )}
                </Badge>
              </dd>
            </div>
          </dl>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-premium-lg border border-card bg-card p-5 shadow-card sm:p-6"
        >
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-bone">
            <CheckCircleIcon
              className="h-5 w-5 text-brass"
              aria-hidden="true"
            />
            {hasPassword
              ? t("settings.changePassword")
              : t("settings.setPassword")}
          </h2>
          {!hasPassword && (
            <p className="text-sm text-ash">{t("settings.setPasswordNote")}</p>
          )}
          <AuthFormError messages={formError} />
          {hasPassword && (
            <Input
              label={t("settings.currentPassword")}
              type="password"
              autoComplete="current-password"
              required
              value={form.currentPassword}
              onChange={updateField("currentPassword")}
            />
          )}
          <Input
            label={t("settings.newPassword")}
            type="password"
            autoComplete="new-password"
            required
            value={form.newPassword}
            onChange={updateField("newPassword")}
          />
          <Input
            label={t("settings.confirmPassword")}
            type="password"
            autoComplete="new-password"
            required
            value={form.confirmPassword}
            onChange={updateField("confirmPassword")}
          />
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            loading={submitting}
          >
            {hasPassword
              ? t("settings.changePassword")
              : t("settings.setPassword")}
          </Button>
        </form>
      </div>
    </PageShell>
  );
};
