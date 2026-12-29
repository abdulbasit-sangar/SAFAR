import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTime as formatDate } from "../../../shared/utils/format.js";
import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import {
  fetchSellers,
  fetchActivityLog,
  approveSeller,
  rejectSeller,
  requestSellerInfo,
  activateSeller,
  deactivateSeller,
  deleteSeller,
  downloadSellerDocument,
} from "../../../services/auth/authApi.js";
import { Badge } from "../../../shared/components/Badge.jsx";
import { Button } from "../../../shared/components/Button.jsx";
import { Textarea } from "../../../shared/components/Input.jsx";
import { Skeleton } from "../../../shared/components/Skeleton.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { EmptyState } from "../../../shared/components/EmptyState.jsx";
import { useToast } from "../../../store/ui/ToastContext.jsx";
import { parseApiError } from "../../../services/api/client.js";
import { VerifiedBadge } from "../../seller/VerificationBanner.jsx";

// Admin Seller Management: inspect the complete submitted profile,
// download private verification documents, approve / reject / request
// more information (reason required), activate/deactivate/delete, and
// see the administrative activity log. Passwords/credentials are never
// returned by the API and never shown here.
export default function SellersPage() {
  const { t } = useTranslation("seller");
  const toast = useToast();
  const {
    data: sellers,
    loading,
    error,
    refetch,
  } = useAsyncData(fetchSellers, []);
  const { data: activity } = useAsyncData(fetchActivityLog, []);
  const [localSellers, setLocalSellers] = useState(null);
  const [pending, setPending] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [decision, setDecision] = useState(null); // {seller, type}
  const [reason, setReason] = useState("");

  const list = localSellers ?? sellers ?? [];
  const syncLocal = (updater) =>
    setLocalSellers((prev) => updater(prev ?? sellers ?? []));
  const stamp = (value) =>
    value
      ? formatDate(value, { dateStyle: "medium", timeStyle: "short" })
      : t("admin.never");

  const run = async (seller, action, fn, successKey) => {
    setPending({ id: seller._id, action });
    try {
      const updated = await fn();
      if (updated) {
        syncLocal((prev) =>
          prev.map((s) => (s._id === seller._id ? { ...s, ...updated } : s)),
        );
      }
      toast.success(t(successKey));
      return true;
    } catch (err) {
      toast.error(parseApiError(err).message);
      return false;
    } finally {
      setPending(null);
    }
  };

  const submitDecision = async () => {
    if (!decision) return;
    const { seller, type } = decision;
    if (type !== "approve" && !reason.trim()) {
      toast.error(t("admin.reasonRequired"));
      return;
    }
    const fn =
      type === "approve"
        ? () => approveSeller(seller._id)
        : type === "reject"
          ? () => rejectSeller(seller._id, reason.trim())
          : () => requestSellerInfo(seller._id, reason.trim());
    const ok = await run(
      seller,
      type,
      fn,
      type === "approve"
        ? "admin.approvedToast"
        : type === "reject"
          ? "admin.rejectedToast"
          : "admin.infoRequestedToast",
    );
    if (ok) {
      setDecision(null);
      setReason("");
    }
  };

  const statusVariant = (status) =>
    status === "verified"
      ? "signal"
      : status === "pending"
        ? "brass"
        : "danger";

  return (
    <div className="container-page py-8 sm:py-10">
      <p className="mb-2 font-mono text-xs uppercase tracking-widest text-brass">
        {t("admin.eyebrow")}
      </p>
      <h1 className="mb-1 font-display text-4xl font-semibold text-bone">
        {t("admin.title")}
      </h1>
      <p className="mb-8 text-sm text-ash">{t("admin.subtitle")}</p>

      {error ? (
        <ErrorState onRetry={refetch} />
      ) : loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : list.length ? (
        <div className="space-y-3">
          {list.map((seller) => {
            const expanded = expandedId === seller._id;
            const busy = pending?.id === seller._id;
            return (
              <div
                key={seller._id}
                className="rounded-premium-lg border border-card bg-card p-4 shadow-card"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {seller.avatarUrl ? (
                    <img
                      src={seller.avatarUrl}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brass/15 font-bold text-brass-dark"
                      aria-hidden="true"
                    >
                      {(seller.username || "S").trim().charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-display text-lg font-semibold text-card">
                        {seller.username}
                      </h3>
                      <VerifiedBadge status={seller.verificationStatus} />
                      <Badge variant={statusVariant(seller.verificationStatus)}>
                        {t(
                          `verification.status.${seller.verificationStatus || "unverified"}`,
                        )}
                      </Badge>
                      <Badge variant={seller.isActive ? "signal" : "danger"}>
                        {seller.isActive
                          ? t("admin.active")
                          : t("admin.deactivated")}
                      </Badge>
                    </div>
                    <p className="ltr-isolate mt-1 font-mono text-xs text-ash rtl:text-end">
                      {seller.email}
                    </p>
                    <p className="mt-1 text-xs text-ash">
                      {t("admin.lastLogin", { date: stamp(seller.lastLogin) })}{" "}
                      · {t("admin.created", { date: stamp(seller.createdAt) })}
                      {seller.verificationSubmittedAt &&
                        ` · ${t("admin.submitted", { date: stamp(seller.verificationSubmittedAt) })}`}
                    </p>
                  </div>
                  <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <Button
                      size="admin"
                      variant="secondary"
                      onClick={() =>
                        setExpandedId(expanded ? null : seller._id)
                      }
                    >
                      {expanded ? t("admin.hideDetails") : t("admin.inspect")}
                    </Button>
                    {seller.verificationStatus !== "verified" && (
                      <Button
                        size="admin"
                        variant="primary"
                        loading={busy && pending.action === "approve"}
                        onClick={() => setDecision({ seller, type: "approve" })}
                      >
                        {t("admin.approve")}
                      </Button>
                    )}
                    <Button
                      size="admin"
                      variant="danger"
                      onClick={() => setDecision({ seller, type: "reject" })}
                    >
                      {t("admin.reject")}
                    </Button>
                    <Button
                      size="admin"
                      variant="secondary"
                      onClick={() =>
                        setDecision({ seller, type: "needs_info" })
                      }
                    >
                      {t("admin.requestInfo")}
                    </Button>
                    {seller.isActive ? (
                      <Button
                        size="admin"
                        variant="danger"
                        loading={busy && pending.action === "deactivate"}
                        onClick={() => {
                          if (
                            window.confirm(
                              t("admin.confirmDeactivate", {
                                name: seller.username,
                              }),
                            )
                          ) {
                            run(
                              seller,
                              "deactivate",
                              () => deactivateSeller(seller._id),
                              "admin.deactivatedToast",
                            );
                          }
                        }}
                      >
                        {t("admin.deactivate")}
                      </Button>
                    ) : (
                      <Button
                        size="admin"
                        variant="primary"
                        loading={busy && pending.action === "activate"}
                        onClick={() =>
                          run(
                            seller,
                            "activate",
                            () => activateSeller(seller._id),
                            "admin.activatedToast",
                          )
                        }
                      >
                        {t("admin.activate")}
                      </Button>
                    )}
                    <Button
                      size="admin"
                      variant="secondary"
                      loading={busy && pending.action === "delete"}
                      onClick={async () => {
                        if (
                          !window.confirm(
                            t("admin.confirmDelete", { name: seller.username }),
                          )
                        )
                          return;
                        const ok = await run(
                          seller,
                          "delete",
                          () => deleteSeller(seller._id),
                          "admin.deletedToast",
                        );
                        if (ok)
                          syncLocal((prev) =>
                            prev.filter((s) => s._id !== seller._id),
                          );
                      }}
                    >
                      {t("admin.delete")}
                    </Button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 border-t border-card pt-4">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      {[
                        [t("verification.phone"), seller.phone],
                        [t("verification.address"), seller.address],
                        [t("verification.city"), seller.city],
                        [t("verification.province"), seller.province],
                        [
                          t("verification.sellerType"),
                          seller.sellerType
                            ? t(`verification.${seller.sellerType}`)
                            : "",
                        ],
                        [t("verification.businessName"), seller.businessName],
                        [
                          t("verification.businessDetails"),
                          seller.businessDetails,
                        ],
                        [
                          t("admin.signInMethods"),
                          (seller.authProviders || ["password"])
                            .map((p) =>
                              p === "google"
                                ? "Google"
                                : t("settings.emailPassword"),
                            )
                            .join(" · "),
                        ],
                        [
                          t("admin.emailVerified"),
                          seller.emailVerified ? t("admin.yes") : t("admin.no"),
                        ],
                        [
                          t("admin.decisionReason"),
                          seller.verificationDecisionReason,
                        ],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-xs uppercase tracking-wider text-ash">
                            {label}
                          </dt>
                          <dd className="mt-0.5 font-medium text-bone">
                            {value || " "}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-4">
                      <p className="text-xs uppercase tracking-wider text-ash">
                        {t("verification.documents")}
                      </p>
                      {seller.verificationDocuments?.length ? (
                        <ul className="mt-2 space-y-2">
                          {seller.verificationDocuments.map((doc) => (
                            <li
                              key={doc.documentId}
                              className="flex flex-wrap items-center gap-3 text-sm"
                            >
                              <span className="font-medium text-bone">
                                {doc.originalName}
                              </span>
                              <span className="text-xs text-ash">
                                {doc.mimeType} ·{" "}
                                {Math.max(
                                  1,
                                  Math.round((doc.size || 0) / 1024),
                                )}{" "}
                                KB
                              </span>
                              <Button
                                size="admin"
                                variant="secondary"
                                onClick={() =>
                                  downloadSellerDocument(
                                    seller._id,
                                    doc.documentId,
                                    doc.originalName,
                                  ).catch((err) =>
                                    toast.error(parseApiError(err).message),
                                  )
                                }
                              >
                                {t("admin.download")}
                              </Button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-sm text-ash">
                          {t("verification.noDocuments")}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title={t("admin.emptyTitle")}
          description={t("admin.emptyDescription")}
        />
      )}

      {decision && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-premium-lg border border-card bg-card p-6 shadow-card">
            <h2 className="font-display text-xl font-semibold text-bone">
              {decision.type === "approve"
                ? t("admin.approveTitle", { name: decision.seller.username })
                : decision.type === "reject"
                  ? t("admin.rejectTitle", { name: decision.seller.username })
                  : t("admin.requestInfoTitle", {
                      name: decision.seller.username,
                    })}
            </h2>
            <p className="mt-2 text-sm text-ash">
              {decision.type === "approve"
                ? t("admin.approveNote")
                : t("admin.reasonNote")}
            </p>
            {decision.type !== "approve" && (
              <div className="mt-4">
                <Textarea
                  label={t("admin.reason")}
                  required
                  rows={4}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            )}
            <div className="mt-6 flex gap-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setDecision(null);
                  setReason("");
                }}
              >
                {t("admin.cancel")}
              </Button>
              <Button
                variant={decision.type === "reject" ? "danger" : "primary"}
                className="flex-1"
                loading={pending?.id === decision.seller._id}
                onClick={submitDecision}
              >
                {decision.type === "approve"
                  ? t("admin.approve")
                  : decision.type === "reject"
                    ? t("admin.reject")
                    : t("admin.requestInfo")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {activity?.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-2xl font-semibold text-bone">
            {t("admin.activityLog")}
          </h2>
          <ul className="space-y-2">
            {activity.slice(0, 50).map((entry) => (
              <li
                key={entry._id}
                className="rounded-xl border border-card bg-card px-4 py-3 text-sm shadow-card"
              >
                <span className="font-semibold text-bone">{entry.action}</span>
                <span className="text-ash">
                  {" · "}
                  {entry.actor?.username || entry.actorRole || " "}
                  {" · "}
                  {stamp(entry.createdAt)}
                </span>
                {entry.details && (
                  <p className="mt-1 text-ash">{entry.details}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
