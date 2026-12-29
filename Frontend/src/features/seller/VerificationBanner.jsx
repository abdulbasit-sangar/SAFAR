import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../store/auth/AuthContext.jsx";
import {
  AlertIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
} from "../../shared/components/icons.jsx";

// Verification status banner shown across the seller dashboard.
// Verified sellers get the verified badge; everyone else gets the
// exact next step for their state.
export const VerificationBanner = () => {
  const { t } = useTranslation("seller");
  const { admin, refreshSeller } = useAuth();

  // Admin may have decided since this session loaded   always re-read
  // the status when the banner appears (focus refresh also covers it).
  useEffect(() => {
    refreshSeller?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!admin || admin.role !== "seller") return null;
  const status = admin.verificationStatus || "unverified";

  if (status === "verified") {
    return (
      <div className="mx-4 mt-4 flex items-center gap-3 rounded-2xl border border-signal/30 bg-signal/10 px-4 py-3 sm:mx-6 lg:mx-8">
        <CheckCircleIcon
          className="h-5 w-5 shrink-0 text-signal-dark"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-bone">
          {t("verification.verifiedMessage")}
          <span className="ms-2 font-normal text-ash">
            {t("verification.verifiedNote")}
          </span>
        </p>
      </div>
    );
  }

  const isPending = status === "pending";
  const message =
    status === "pending"
      ? t("verification.pendingMessage")
      : status === "rejected"
        ? t("verification.rejectedMessage", {
            reason: admin.verificationDecisionReason || "",
          })
        : status === "needs_info"
          ? t("verification.needsInfoMessage", {
              reason: admin.verificationDecisionReason || "",
            })
          : t("verification.notVerifiedMessage");

  return (
    <div className="mx-4 mt-4 flex flex-col gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10 sm:mx-6 sm:flex-row sm:items-center lg:mx-8">
      {isPending ? (
        <ClipboardCheckIcon
          className="h-5 w-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
      ) : (
        <AlertIcon
          className="h-5 w-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
      )}
      <p className="flex-1 text-sm font-medium text-bone">{message}</p>
      {!isPending && (
        <Link
          to="/seller/verification"
          className="shrink-0 rounded-xl bg-brass px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        >
          {t("verification.completeProfile")}
        </Link>
      )}
    </div>
  );
};

export const VerifiedBadge = ({ status }) => {
  const { t } = useTranslation("seller");
  if (status !== "verified") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-signal/30 bg-signal/10 px-2 py-0.5 text-[11px] font-semibold text-signal-dark">
      <CheckCircleIcon className="h-3.5 w-3.5" aria-hidden="true" />
      {t("verification.verifiedShort")}
    </span>
  );
};
