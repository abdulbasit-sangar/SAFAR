import { useTranslation } from "react-i18next";
import { Badge } from "../../../shared/components/Badge.jsx";

const VARIANT_BY_STATUS = {
  upcoming: "brass",
  live: "signal",
  ended: "neutral",
  postponed: "neutral",
  cancelled: "danger",
  unknown: "neutral",
};

export const AuctionStatusBadge = ({ status }) => {
  const { t } = useTranslation("auction");
  return (
    <Badge variant={VARIANT_BY_STATUS[status] || "neutral"}>
      {t(`status.${status || "unknown"}`)}
    </Badge>
  );
};

export const PublicationBadge = ({ status }) => {
  const { t } = useTranslation("auction");
  return (
    <Badge variant={status === "published" ? "brass" : status === "draft" ? "neutral" : "danger"}>
      {t(`publication.${status || "draft"}`)}
    </Badge>
  );
};
