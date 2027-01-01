import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useOptionLabel } from "../../../i18n/optionLabels.js";
import { SearchableSelect } from "../../../shared/components/SearchableSelect.jsx";
import {
  CalendarIcon,
  CarFrontIcon,
  CarSilhouetteIcon,
  ChevronDownIcon,
  EngineIcon,
  FuelIcon,
  GearIcon,
  HashIcon,
  LayersIcon,
  MapPinIcon,
  PaletteIcon,
  ResetIcon,
} from "../../../shared/components/icons.jsx";
import { CAR_COLOR_OPTIONS } from "../../../shared/constants/carColors.js";
import { useCarOptions } from "../../../shared/hooks/useCarOptions.js";

// One accordion row in the filter window: line icon + label, the chosen
// value as a quiet hint, chevron on the end side. Clicking expands the
// row to reveal that field's controls; the chevron rotates while open.
// Logical properties (ms-auto / ps-8 / text-start) mirror it in RTL.
const FilterSection = ({
  icon: Icon,
  title,
  valueLabel = "",
  open,
  onToggle,
  // `disabled` rows (Model before a Brand is chosen) stay displayed
  // but the header itself is not clickable or focusable, and the row
  // cannot expand, until the row is enabled.
  disabled = false,
  children,
}) => (
  <div className="border-b border-card last:border-b-0">
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-expanded={open}
      className={clsx(
        "flex w-full items-center gap-2.5 rounded-sm py-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/40 lg:gap-3 lg:py-3.5",
        disabled && "cursor-not-allowed",
      )}
    >
      <Icon
        className={clsx(
          "h-[18px] w-[18px] shrink-0 lg:h-5 lg:w-5",
          open || valueLabel ? "text-icon-accent" : "text-ash",
        )}
        aria-hidden="true"
      />
      <span className="text-[13px] font-semibold text-bone lg:text-sm">{title}</span>
      {valueLabel && (
        <span className="ms-auto max-w-[45%] truncate text-[11px] font-medium text-ash lg:text-xs">
          {valueLabel}
        </span>
      )}
      <ChevronDownIcon
        className={clsx(
          "h-3.5 w-3.5 shrink-0 text-ash transition-transform duration-200 lg:h-4 lg:w-4",
          !valueLabel && "ms-auto",
          open && "rotate-180",
        )}
        aria-hidden="true"
      />
    </button>
    {/* No bottom padding here: dropdown rows render a zero-height
    anchor (panel is fixed), so padding would only make the row
    jump taller on expand and shift the rows below. Fields with
    real visible height (Registration input) carry their own
    bottom margin instead. */}
    {open && <div className="ps-7 lg:ps-8">{children}</div>}
  </div>
);

export const emptyFilters = () => ({
  registrationNumber: "",
  brand: "",
  model: "",
  province: "",
  color: "",
  fuelType: "",
  bodyType: "",
  transmission: "",
  condition: "",
  engineCC: "",
  minPrice: "",
  maxPrice: "",
  minYear: "",
  maxYear: "",
  minMileage: "",
  maxMileage: "",
  sort: "newest",
});

export const FilterPanel = ({
  initialValues,
  fixedProvince = "",
  onApply,
  onReset,
  // Sort rows rendered at the top of the scrollable fields, so they
  // scroll with the accordion while Apply/Reset stay fixed below.
  sortSection = null,
}) => {
  const { t } = useTranslation("catalog");
  const loadingText = t("select.loading", { ns: "common" });
  const label = useOptionLabel();
  const [values, setValues] = useState({
    ...emptyFilters(),
    ...initialValues,
  });
  // Which accordion row is expanded (one at a time, all closed first
  // the value hint on each row shows what is already set).
  const [openSection, setOpenSection] = useState("");
  // Year picks Min first, then Max, inside the same open row.
  const [yearStep, setYearStep] = useState("min");

  // Clicking a row shows its dropdown directly (no placeholder
  // field), so when that dropdown closes   value picked, Escape, or
  // outside click   the row collapses too, leaving no empty gap.
  // Clicking the open row's own header closes the dropdown first
  // (outside click) and the header click lands right after; remember
  // the collapse briefly so that click doesn't reopen the row.
  const dropdownCloseRef = useRef({ section: "", at: 0 });
  const collapseSection = (section) => {
    dropdownCloseRef.current = { section, at: Date.now() };
    setOpenSection((current) => (current === section ? "" : current));
  };
  const toggleSection = (section) => {
    const lastClose = dropdownCloseRef.current;
    if (lastClose.section === section && Date.now() - lastClose.at < 300) {
      return;
    }

    if (section === "year") setYearStep("min");
    setOpenSection((current) => (current === section ? "" : section));
  };

  // Clearing the Brand re-blocks the Model row (see its `disabled`
  // header below)   collapse it too if it was open.
  useEffect(() => {
    if (!values.brand && openSection === "model") setOpenSection("");
  }, [values.brand, openSection]);

  // One click on a row opens its control directly: dropdown rows pass
  // `autoOpen` to their SearchableSelect, and the Registration text
  // field is focused on expand   desktop only, so phones don't pop the
  // keyboard or jump the scroll position.
  const registrationInputRef = useRef(null);
  useEffect(() => {
    if (openSection !== "registrationNumber") return;
    if (!window.matchMedia?.("(pointer: fine)").matches) return;

    requestAnimationFrame(() => {
      registrationInputRef.current?.focus({ preventScroll: true });
    });
  }, [openSection]);

  // The listings page drives its filters from the URL, so a reset (or chip
  // removal) done outside this panel must clear these fields too   the
  // panel's own reset button is not the only place that can reset.
  useEffect(() => {
    setValues({ ...emptyFilters(), ...initialValues });
  }, [initialValues]);

  const {
    options,
    loading: optionsLoading,
    error: optionsError,
    refetch: refetchOptions,
  } = useCarOptions();

  const update = (key, value) => {
    setValues((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const updateBrand = (brand) => {
    setValues((previous) => ({
      ...previous,
      brand,
      model: "",
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    // A category tab's location is predefined and read-only here, so it
    // is always applied exactly as the tab defines it.
    onApply({ ...values, province: fixedProvince || values.province });
  };

  const handleReset = () => {
    const cleared = { ...emptyFilters(), province: fixedProvince };
    setValues(cleared);
    onReset(cleared);
  };

  const locationOptions = (options?.provinces ?? []).map((province) => ({
    value: province,
    label: label("province", province),
  }));
  if (
    fixedProvince &&
    !locationOptions.some((option) => option.value === fixedProvince)
  ) {
    locationOptions.unshift({
      value: fixedProvince,
      label: label("province", fixedProvince),
    });
  }

  const yearOptions = (options?.years ?? []).map((year) => ({
    value: String(year),
    label: String(year),
  }));

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 w-full flex-1 flex-col"
    >
      {/* Fields scroll inside the modal; the footer below stays fixed. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 lg:px-5">
        {sortSection}
        {optionsError && (
          <div
            role="alert"
            className="
            mt-4
            flex
            items-start
            justify-between
            gap-3
            rounded-xl
            border
            border-danger/20
            bg-danger/5
            px-3
            py-2.5
          "
          >
            <div>
              <p className="text-xs font-semibold text-danger">
                {t("filters.optionsUnavailable")}
              </p>

              <p className="mt-0.5 text-[11px] leading-5 text-ash">
                {t("filters.optionsUnavailableDescription")}
              </p>
            </div>

            <button
              type="button"
              onClick={refetchOptions}
              className="
              shrink-0
              rounded-lg
              px-2
              py-1
              text-xs
              font-semibold
              text-danger
              transition-colors
              hover:bg-danger/10
            "
            >
              {t("filters.retry")}
            </button>
          </div>
        )}

        {/* Accordion rows: icon + label + chevron, expanding to the
          field's controls. Same fields, same pending-until-Apply
          values as before   only the presentation changed. */}
        <FilterSection
          icon={HashIcon}
          title={t("filters.registrationNumber")}
          valueLabel={values.registrationNumber}
          open={openSection === "registrationNumber"}
          onToggle={() => toggleSection("registrationNumber")}
        >
          {/* Registration Number: exact lookup, e.g. REG # : 1. The
            backend also accepts flexible forms and normalises it. */}
          <label htmlFor="filter-registration-number" className="sr-only">
            {t("filters.registrationNumber")}
          </label>
          <input
            ref={registrationInputRef}
            id="filter-registration-number"
            type="text"
            dir="ltr"
            value={values.registrationNumber}
            onChange={(event) =>
              update("registrationNumber", event.target.value)
            }
            placeholder={t("filters.registrationNumberPlaceholder")}
            className="mb-3 h-10 w-full rounded-md border border-card bg-white/70 px-3 text-[13px] font-medium text-bone shadow-sm outline-none transition-all placeholder:text-ash/70 focus:border-brass focus:ring-2 focus:ring-brass/40 lg:mb-4 lg:h-11 lg:text-sm"
          />
        </FilterSection>

        <FilterSection
          icon={CarFrontIcon}
          title={t("filters.brand")}
          valueLabel={values.brand}
          open={openSection === "brand"}
          onToggle={() => toggleSection("brand")}
        >
          <SearchableSelect
            label={t("filters.brand")}
            labelClassName="sr-only"
            value={values.brand}
            onChange={updateBrand}
            options={(options?.brands ?? []).map((brand) => ({
              value: brand,
              label: brand,
            }))}
            placeholder={optionsLoading ? loadingText : t("filters.anyBrand")}
            disabled={optionsLoading}
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("brand")}
          />
        </FilterSection>

        {/* Model is always displayed but not clickable until a Brand
          is chosen: the disabled header cannot expand the row.
          Selecting a Brand makes it clickable again; clearing the
          Brand blocks it again, collapses it if open, and clears the
          model value, as before. */}
        <FilterSection
          icon={LayersIcon}
          title={t("filters.model")}
          valueLabel={values.model}
          open={openSection === "model"}
          onToggle={() => toggleSection("model")}
          disabled={!values.brand}
        >
          <SearchableSelect
            id="filter-model"
            label={t("filters.model")}
            labelClassName="sr-only"
            value={values.model}
            onChange={(model) => update("model", model)}
            options={(options?.modelsByBrand?.[values.brand] ?? []).map(
              (model) => ({
                value: model,
                label: model,
              }),
            )}
            placeholder={t("filters.anyModel")}
            disabled={!values.brand || optionsLoading}
            disabledLabel={
              !values.brand ? t("filters.selectBrandFirst") : undefined
            }
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("model")}
          />
        </FilterSection>

        {fixedProvince ? (
          // Category tab: location is predefined and read-only, so the
          // row is not expandable   it simply shows the tab's location.
          <div className="flex items-center gap-2.5 border-b border-card py-2.5 lg:gap-3 lg:py-3.5">
            <MapPinIcon
              className="h-[18px] w-[18px] shrink-0 text-icon-accent lg:h-5 lg:w-5"
              aria-hidden="true"
            />
            <span className="text-[13px] font-semibold text-bone lg:text-sm">
              {t("filters.location")}
            </span>
            <span className="ms-auto max-w-[45%] truncate text-[11px] font-medium text-ash lg:text-xs">
              {label("province", fixedProvince)}
            </span>
          </div>
        ) : (
          <FilterSection
            icon={MapPinIcon}
            title={t("filters.location")}
            valueLabel={
              values.province ? label("province", values.province) : ""
            }
            open={openSection === "location"}
            onToggle={() => toggleSection("location")}
          >
            <SearchableSelect
              label={t("filters.location")}
              labelClassName="sr-only"
              value={values.province}
              onChange={(province) => update("province", province)}
              options={locationOptions}
              placeholder={
                optionsLoading ? loadingText : t("filters.anyLocation")
              }
              disabled={optionsLoading}
              compact
              autoOpen
              hideTrigger
              onClose={() => collapseSection("location")}
            />
          </FilterSection>
        )}

        <FilterSection
          icon={PaletteIcon}
          title={t("filters.color")}
          valueLabel={values.color ? label("color", values.color) : ""}
          open={openSection === "color"}
          onToggle={() => toggleSection("color")}
        >
          {/* Same 60 standard colours as Create Listing: the English
            value is sent as the filter, the label follows the
            selected language. */}
          <SearchableSelect
            label={t("filters.color")}
            labelClassName="sr-only"
            value={values.color}
            onChange={(color) => update("color", color)}
            options={CAR_COLOR_OPTIONS.map((color) => ({
              value: color,
              label: label("color", color),
            }))}
            placeholder={t("filters.anyColor")}
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("color")}
          />
        </FilterSection>

        <FilterSection
          icon={FuelIcon}
          title={t("specs.fuelType")}
          valueLabel={values.fuelType ? label("fuelType", values.fuelType) : ""}
          open={openSection === "fuelType"}
          onToggle={() => toggleSection("fuelType")}
        >
          <SearchableSelect
            label={t("specs.fuelType")}
            labelClassName="sr-only"
            value={values.fuelType}
            onChange={(fuelType) => update("fuelType", fuelType)}
            options={(options?.fuelTypes ?? []).map((fuelType) => ({
              value: fuelType,
              label: label("fuelType", fuelType),
            }))}
            placeholder={
              optionsLoading ? loadingText : t("filters.anyFuelType")
            }
            disabled={optionsLoading}
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("fuelType")}
          />
        </FilterSection>

        <FilterSection
          icon={GearIcon}
          title={t("specs.transmission")}
          valueLabel={
            values.transmission
              ? label("transmission", values.transmission)
              : ""
          }
          open={openSection === "transmission"}
          onToggle={() => toggleSection("transmission")}
        >
          <SearchableSelect
            label={t("specs.transmission")}
            labelClassName="sr-only"
            value={values.transmission}
            onChange={(transmission) => update("transmission", transmission)}
            options={(options?.transmissions ?? []).map((transmission) => ({
              value: transmission,
              label: label("transmission", transmission),
            }))}
            placeholder={
              optionsLoading ? loadingText : t("filters.anyTransmission")
            }
            disabled={optionsLoading}
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("transmission")}
          />
        </FilterSection>

        <FilterSection
          icon={CarSilhouetteIcon}
          title={t("specs.bodyType")}
          valueLabel={values.bodyType ? label("bodyType", values.bodyType) : ""}
          open={openSection === "bodyType"}
          onToggle={() => toggleSection("bodyType")}
        >
          <SearchableSelect
            label={t("specs.bodyType")}
            labelClassName="sr-only"
            value={values.bodyType}
            onChange={(bodyType) => update("bodyType", bodyType)}
            options={(options?.bodyTypes ?? []).map((bodyType) => ({
              value: bodyType,
              label: label("bodyType", bodyType),
            }))}
            placeholder={
              optionsLoading ? loadingText : t("filters.anyBodyType")
            }
            disabled={optionsLoading}
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("bodyType")}
          />
        </FilterSection>

        <FilterSection
          icon={EngineIcon}
          title={t("filters.engineType")}
          valueLabel={
            values.engineCC
              ? t("specs.engineCc", { value: values.engineCC })
              : ""
          }
          open={openSection === "engineCC"}
          onToggle={() => toggleSection("engineCC")}
        >
          <SearchableSelect
            label={t("filters.engineType")}
            labelClassName="sr-only"
            value={values.engineCC}
            onChange={(engineCC) => update("engineCC", engineCC)}
            options={(options?.engineCC ?? []).map((engineCC) => ({
              value: String(engineCC),
              label: t("specs.engineCc", { value: engineCC }),
            }))}
            placeholder={
              optionsLoading ? loadingText : t("filters.anyEngineType")
            }
            disabled={optionsLoading}
            compact
            autoOpen
            hideTrigger
            onClose={() => collapseSection("engineCC")}
          />
        </FilterSection>

        <FilterSection
          icon={CalendarIcon}
          title={t("specs.year")}
          valueLabel={
            values.minYear && values.maxYear
              ? `${values.minYear} – ${values.maxYear}`
              : values.minYear || values.maxYear
          }
          open={openSection === "year"}
          onToggle={() => toggleSection("year")}
        >
          {/* Min first, then Max, in the same open row: picking Min
            swaps straight to the Max dropdown (full width, same
            position, label shows which year is being picked);
            picking Max   or dismissing either   collapses the row. */}
          {yearStep === "min" ? (
            <SearchableSelect
              label={t("filters.minYear")}
              value={values.minYear}
              onChange={(year) => update("minYear", year)}
              options={yearOptions}
              placeholder={optionsLoading ? loadingText : t("filters.anyYear")}
              disabled={optionsLoading}
              compact
              autoOpen
              hideTrigger
              onClose={(reason) => {
                if (reason === "select") {
                  setYearStep("max");
                } else {
                  setYearStep("min");
                  collapseSection("year");
                }
              }}
            />
          ) : (
            <SearchableSelect
              label={t("filters.maxYear")}
              value={values.maxYear}
              onChange={(year) => update("maxYear", year)}
              options={yearOptions}
              placeholder={optionsLoading ? loadingText : t("filters.anyYear")}
              disabled={optionsLoading}
              compact
              autoOpen
              hideTrigger
              onClose={() => {
                setYearStep("min");
                collapseSection("year");
              }}
            />
          )}
        </FilterSection>
      </div>

      {/* Fixed footer: always visible while the fields above scroll. */}
      <div className="flex shrink-0 gap-2 border-t border-card bg-white px-3.5 py-2.5 lg:gap-3 lg:px-5 lg:py-3">
        <button
          type="submit"
          className="
            flex
            h-10
            lg:h-11
flex-1
items-center
justify-center
rounded-md
            bg-brass
            px-4
            text-[13px]
            lg:text-sm
            font-semibold
            text-graphite-950
            shadow-sm
            transition-all
            hover:bg-brass-dark
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-brass/50
          "
        >
          {t("filters.apply")}
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="
            flex
            h-10
            lg:h-11
            shrink-0
            items-center
            justify-center
            gap-2
            rounded-md
            border
            border-card
            bg-white
            px-4
            text-[13px]
            lg:text-sm
            font-semibold
            text-ash
            transition-all
            hover:border-brass/40
            hover:text-bone
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-brass/40
          "
        >
          <ResetIcon
            className="h-[18px] w-[18px] shrink-0 text-current lg:h-5 lg:w-5"
            aria-hidden="true"
          />
          {t("filters.reset")}
        </button>
      </div>
    </form>
  );
};
