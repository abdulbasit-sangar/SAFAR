import { useTranslation } from "react-i18next";
import { Input, Select } from "../../../shared/components/Input.jsx";
import { Button } from "../../../shared/components/Button.jsx";

// Controlled filter panel for the public auction list. Values are owned
// by the parent page (URL query state); this component only renders.
export const AuctionFilters = ({ filters, onChange, onClear }) => {
  const { t } = useTranslation("auction");
  const set = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  return (
    <section aria-label={t("filters.title")} className="rounded-premium-lg border border-card bg-card p-4 shadow-card sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input label={t("filters.make")} value={filters.make || ""} onChange={set("make")} placeholder={t("filters.make")} />
        <Input label={t("filters.model")} value={filters.model || ""} onChange={set("model")} placeholder={t("filters.model")} />
        <Input label={t("filters.yearFrom")} type="number" value={filters.yearFrom || ""} onChange={set("yearFrom")} />
        <Input label={t("filters.yearTo")} type="number" value={filters.yearTo || ""} onChange={set("yearTo")} />
        <Input label={t("filters.state")} value={filters.state || ""} onChange={set("state")} placeholder={t("filters.state")} />
        <Input label={t("filters.titleType")} value={filters.titleType || ""} onChange={set("titleType")} placeholder={t("filters.titleType")} />
        <Input label={t("filters.minPrice")} type="number" min="0" value={filters.minPrice || ""} onChange={set("minPrice")} />
        <Input label={t("filters.maxPrice")} type="number" min="0" value={filters.maxPrice || ""} onChange={set("maxPrice")} />
        <Select label={t("filters.status")} value={filters.auctionStatus || ""} onChange={set("auctionStatus")}>
          <option value="">{t("filters.all")}</option>
          <option value="upcoming">{t("filters.upcomingOnly")}</option>
          <option value="past">{t("filters.pastOnly")}</option>
          <option value="live">{t("status.live")}</option>
          <option value="ended">{t("status.ended")}</option>
          <option value="postponed">{t("status.postponed")}</option>
          <option value="cancelled">{t("status.cancelled")}</option>
        </Select>
        <Select label={t("filters.runAndDrive")} value={filters.runAndDrive || ""} onChange={set("runAndDrive")}>
          <option value="">{t("filters.all")}</option>
          <option value="yes">{t("form.yes")}</option>
          <option value="no">{t("form.no")}</option>
          <option value="unknown">{t("form.unknown")}</option>
        </Select>
        <Select label={t("filters.sort")} value={filters.sort || "upcoming"} onChange={set("sort")}>
          <option value="upcoming">{t("sort.upcoming")}</option>
          <option value="newest">{t("sort.newest")}</option>
          <option value="price_asc">{t("sort.priceAsc")}</option>
          <option value="price_desc">{t("sort.priceDesc")}</option>
        </Select>
        <div className="flex items-end">
          <Button variant="secondary" size="md" onClick={onClear} className="w-full">
            {t("filters.clear")}
          </Button>
        </div>
      </div>
    </section>
  );
};
