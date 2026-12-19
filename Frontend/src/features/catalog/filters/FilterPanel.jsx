import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useOptionLabel } from "../../../i18n/optionLabels.js";
import { SearchableSelect } from "../../../shared/components/SearchableSelect.jsx";
import { CAR_COLOR_OPTIONS } from "../../../shared/constants/carColors.js";
import { useCarOptions } from "../../../shared/hooks/useCarOptions.js";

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
}) => {
  const { t } = useTranslation("catalog");
  const loadingText = t("select.loading", { ns: "common" });
  const label = useOptionLabel();
  const [values, setValues] = useState({
    ...emptyFilters(),
    ...initialValues,
  });

  // The listings page drives its filters from the URL, so a reset (or chip
  // removal) done outside this panel must clear these fields too — the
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
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
      {optionsError && (
        <div
          role="alert"
          className="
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

      {/* Registration Number: exact lookup, e.g. SAF-000001. The backend
          also accepts "SAF-1" / "1" and normalises it. */}
      <div>
        <label
          htmlFor="filter-registration-number"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ash"
        >
          {t("filters.registrationNumber")}
        </label>
        <input
          id="filter-registration-number"
          type="text"
          dir="ltr"
          value={values.registrationNumber}
          onChange={(event) =>
            update("registrationNumber", event.target.value)
          }
          placeholder={t("filters.registrationNumberPlaceholder")}
          className="h-11 w-full rounded-md border border-card bg-white/70 px-3 text-sm font-medium text-bone shadow-sm outline-none transition-all placeholder:text-ash/70 focus:border-brass focus:ring-2 focus:ring-brass/40"
        />
      </div>

      <SearchableSelect
        label={t("filters.brand")}
        value={values.brand}
        onChange={updateBrand}
        options={(options?.brands ?? []).map((brand) => ({
          value: brand,
          label: brand,
        }))}
        placeholder={optionsLoading ? loadingText : t("filters.anyBrand")}
        disabled={optionsLoading}
        compact
      />

      <SearchableSelect
        id="filter-model"
        label={t("filters.model")}
        value={values.model}
        onChange={(model) => update("model", model)}
        options={(options?.modelsByBrand?.[values.brand] ?? []).map(
          (model) => ({
            value: model,
            label: model,
          }),
        )}
        placeholder={
          values.brand ? t("filters.anyModel") : t("filters.selectBrandFirst")
        }
        disabled={!values.brand}
        disabledLabel={t("filters.selectBrandFirst")}
        compact
      />

      <SearchableSelect
        label={t("filters.location")}
        value={fixedProvince || values.province}
        onChange={(province) => update("province", province)}
        options={locationOptions}
        placeholder={optionsLoading ? loadingText : t("filters.anyLocation")}
        disabled={optionsLoading || !!fixedProvince}
        disabledLabel={
          fixedProvince ? label("province", fixedProvince) : undefined
        }
        compact
      />

      {/* Same 60 standard colours as Create Listing: the English value is
          sent as the filter, the label follows the selected language. */}
      <SearchableSelect
        label={t("filters.color")}
        value={values.color}
        onChange={(color) => update("color", color)}
        options={CAR_COLOR_OPTIONS.map((color) => ({
          value: color,
          label: label("color", color),
        }))}
        placeholder={t("filters.anyColor")}
        compact
      />

      <SearchableSelect
        label={t("specs.fuelType")}
        value={values.fuelType}
        onChange={(fuelType) => update("fuelType", fuelType)}
        options={(options?.fuelTypes ?? []).map((fuelType) => ({
          value: fuelType,
          label: label("fuelType", fuelType),
        }))}
        placeholder={optionsLoading ? loadingText : t("filters.anyFuelType")}
        disabled={optionsLoading}
        compact
      />

      <SearchableSelect
        label={t("specs.transmission")}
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
      />

      <SearchableSelect
        label={t("specs.bodyType")}
        value={values.bodyType}
        onChange={(bodyType) => update("bodyType", bodyType)}
        options={(options?.bodyTypes ?? []).map((bodyType) => ({
          value: bodyType,
          label: label("bodyType", bodyType),
        }))}
        placeholder={optionsLoading ? loadingText : t("filters.anyBodyType")}
        disabled={optionsLoading}
        compact
      />

      <SearchableSelect
        label={t("filters.engineType")}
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
      />

      <div className="grid w-full grid-cols-2 gap-3">
        <SearchableSelect
          label={t("filters.minYear")}
          value={values.minYear}
          onChange={(year) => update("minYear", year)}
          options={yearOptions}
          placeholder={optionsLoading ? loadingText : t("filters.anyYear")}
          disabled={optionsLoading}
          compact
        />

        <SearchableSelect
          label={t("filters.maxYear")}
          value={values.maxYear}
          onChange={(year) => update("maxYear", year)}
          options={yearOptions}
          placeholder={optionsLoading ? loadingText : t("filters.anyYear")}
          disabled={optionsLoading}
          compact
        />
      </div>

      </div>

      {/* Fixed footer: always visible while the fields above scroll. */}
      <div className="flex shrink-0 gap-3 border-t border-card bg-white px-4 py-3 sm:px-5">
        <button
          type="submit"
          className="
            flex
            h-11
            flex-1
            items-center
            justify-center
            rounded-xl
            bg-brass
            px-4
            text-sm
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
            h-11
            shrink-0
            rounded-xl
            border
            border-card
            bg-white
            px-4
            text-sm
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
          {t("filters.reset")}
        </button>
      </div>
    </form>
  );
};