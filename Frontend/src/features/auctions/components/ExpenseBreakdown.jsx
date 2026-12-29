import { useTranslation } from "react-i18next";
import { formatCents } from "../utils/auctionMoney.js";

// Expense breakdown   renders ONLY the lines a quotation actually has.
// Nothing is invented: no estimate exists → the parent shows noEstimate
// instead of this component. The SAFAR fee line is labelled, never hidden.
export const ExpenseBreakdown = ({ quotation }) => {
  const { t } = useTranslation("auction");
  if (!quotation) return null;
  return (
    <div className="rounded-premium-lg border border-card bg-card p-5 shadow-card">
      <h3 className="font-display text-lg font-semibold text-bone">
        {t("quotation.lines")}
      </h3>
      <dl className="mt-4 space-y-2">
        {quotation.lines.map((line, i) => (
          <div
            key={i}
            className="flex items-baseline justify-between gap-3 text-sm"
          >
            <dt className="text-ash">
              {line.category === "safar_service_fee"
                ? t("quotation.feeLine")
                : line.description}
            </dt>
            <dd className="font-mono font-semibold text-bone" dir="ltr">
              {formatCents(
                line.amountCents,
                line.currency || quotation.currency,
              )}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-card pt-3 text-base">
          <dt className="font-semibold text-bone">{t("quotation.total")}</dt>
          <dd className="font-mono font-bold text-bone" dir="ltr">
            {formatCents(quotation.totalCents, quotation.currency)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <dt className="text-ash">{t("quotation.maxBid")}</dt>
          <dd className="font-mono font-semibold text-bone" dir="ltr">
            {formatCents(quotation.maxBidCents, quotation.maxBidCurrency)}
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-ash">{t("detail.feeNote")}</p>
    </div>
  );
};
