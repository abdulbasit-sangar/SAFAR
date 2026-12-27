import { useTranslation } from "react-i18next";
import LoginPage from "./LoginPage.jsx";

// Route: /seller/login — seller only (legacy manager accounts sign in
// here too and are migrated to seller by the backend).
export default function SellerLoginPage({ embedded, onSuccess, onSwitchMode, onClose } = {}) {
  const { t } = useTranslation("seller");
  return (
    <LoginPage
      embedded={embedded}
      onSuccess={onSuccess}
      onSwitchMode={onSwitchMode}
      onClose={onClose}
      expectedRole="seller"
      dashboardPath="/seller/dashboard"
      heading={{
        eyebrow: t("auth.eyebrow"),
        title: t("auth.signInTitle"),
        subtitle: t("auth.signInSubtitle"),
      }}
    />
  );
}
