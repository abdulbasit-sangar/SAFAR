import { useTranslation } from "react-i18next";
import { useOptionLabel } from "../../../i18n/optionLabels.js";
import {
  formatDate,
  formatMileage,
  formatPrice,
  publicCarLocation,
} from "../../../shared/utils/format.js";
import { LOCATION_USA_AUCTION } from "../../../shared/constants/locations.js";
import { usaEstimatedTotal } from "../../../shared/utils/expenseTotals.js";
import {
  CalendarIcon,
  GaugeIcon,
  FuelIcon,
  GearIcon,
  EngineIcon,
  MapPinIcon,
  AwardIcon,
  CarSilhouetteIcon,
  BanknoteIcon,
  CheckCircleIcon,
  PaletteIcon,
  CarFrontIcon,
  HashIcon,
} from "../../../shared/components/icons.jsx";

const SpecCell = ({ icon: Icon, label, value }) => {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 sm:gap-4 py-2.5 sm:py-3 border-b border-card">
      <span className="flex min-w-0 items-center gap-1.5 sm:gap-2 text-ash text-[11px] sm:text-xs uppercase tracking-wider">
        {Icon && <Icon className="w-4 h-4 text-icon-accent shrink-0" />}
        {label}
      </span>
      <span className="min-w-0 break-words text-bone text-[13px] sm:text-sm font-mono text-end">{value}</span>
    </div>
  );
};

/**
 * SpecsGrid   the "Specification" section (spec requirement #15), rendered
 * directly below the image gallery on the details page (see
 * CarDetailsPage.jsx). Covers every field the spec calls out   Make/Model/
 * Year/Price+Currency/Mileage+Unit/Fuel/Transmission/Engine/
 * Condition/Color/VIN/Province+City/Import date   in one place, so it's
 * intentionally the ONLY place these are repeated (title/price panel above
 * it stay focused on the at-a-glance figures, not a full spec dump).
 */
export const SpecsGrid = ({ car }) => {
  const { t } = useTranslation("catalog");
  const label = useOptionLabel();
  // USA Auction Cars: the specification table shows the estimated total
  // cost, never the static price (the "Estimated total" hint sits in the
  // price panel directly above this table).
  const isUsa = car.province === LOCATION_USA_AUCTION;
  return (
    <div className="grid sm:grid-cols-2 gap-x-10">
      <div>
        <SpecCell icon={AwardIcon} label={t("specs.brand")} value={car.brand} />
        <SpecCell
          icon={CarSilhouetteIcon}
          label={t("specs.model")}
          value={car.model}
        />
        <SpecCell
          icon={CalendarIcon}
          label={t("specs.year")}
          value={car.year}
        />
        <SpecCell
          icon={BanknoteIcon}
          label={t("specs.price")}
          value={
            isUsa
              ? formatPrice(usaEstimatedTotal(car), "USD")
              : formatPrice(car.price, car.currency)
          }
        />
        <SpecCell
          icon={GaugeIcon}
          label={t("specs.mileage")}
          value={formatMileage(car.mileage, car.mileageUnit)}
        />
        <SpecCell
          icon={CheckCircleIcon}
          label={t("specs.condition")}
          value={label("condition", car.condition)}
        />
        <SpecCell
          icon={PaletteIcon}
          label={t("specs.color")}
          value={car.color}
        />
        <SpecCell
          icon={PaletteIcon}
          label={t("specs.interior")}
          value={car.interiorColor}
        />
      </div>
      <div>
        <SpecCell
          icon={FuelIcon}
          label={t("specs.fuelType")}
          value={label("fuelType", car.fuelType)}
        />
        <SpecCell
          icon={CarFrontIcon}
          label={t("specs.bodyType")}
          value={label("bodyType", car.bodyType)}
        />
        <SpecCell
          icon={GearIcon}
          label={t("specs.transmission")}
          value={label("transmission", car.transmission)}
        />
        <SpecCell
          icon={EngineIcon}
          label={t("specs.engine")}
          value={
            isUsa && car.engineType
              ? car.engineType
              : car.engineCC
                ? t("specs.engineCc", { value: car.engineCC })
                : null
          }
        />
        {/* USA listings show the entered address (or "USA"), never the
          province label   see publicCarLocation. */}
        <SpecCell
          icon={MapPinIcon}
          label={t("specs.location")}
          value={publicCarLocation(car)}
        />
        <SpecCell
          icon={HashIcon}
          label={t("specs.vin")}
          value={
            car.vin ? <span className="ltr-isolate">{car.vin}</span> : null
          }
        />
        <SpecCell
          icon={HashIcon}
          label={t("specs.registrationNumber")}
          value={
            car.registrationNumber ? (
              <span className="ltr-isolate">{car.registrationNumber}</span>
            ) : null
          }
        />
        <SpecCell
          icon={CalendarIcon}
          label={t("specs.imported")}
          value={formatDate(car.importedDate)}
        />
      </div>
    </div>
  );
};
