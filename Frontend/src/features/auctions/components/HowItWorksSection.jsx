import { useTranslation } from "react-i18next";

const STEPS = [
  { n: 1, titleKey: "howItWorks.step1Title", textKey: "howItWorks.step1Text" },
  { n: 2, titleKey: "howItWorks.step2Title", textKey: "howItWorks.step2Text" },
  { n: 3, titleKey: "howItWorks.step3Title", textKey: "howItWorks.step3Text" },
  { n: 4, titleKey: "howItWorks.step4Title", textKey: "howItWorks.step4Text" },
];

export const HowItWorksSection = () => {
  const { t } = useTranslation("auction");
  return (
    <section aria-label={t("howItWorks.title")} className="rounded-premium-lg border border-card bg-card p-5 shadow-card sm:p-6">
      <h2 className="font-display text-xl font-semibold text-bone">{t("howItWorks.title")}</h2>
      <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step) => (
          <li key={step.n} className="rounded-xl bg-graphite-100 p-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand font-mono text-sm font-bold text-white" dir="ltr">
              {step.n}
            </span>
            <h3 className="mt-3 font-display text-base font-semibold text-bone">{t(step.titleKey)}</h3>
            <p className="mt-1 text-sm text-ash">{t(step.textKey)}</p>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-ash">{t("disclaimer")}</p>
      <p className="mt-1 text-sm text-ash">{t("noBidNote")}</p>
    </section>
  );
};
