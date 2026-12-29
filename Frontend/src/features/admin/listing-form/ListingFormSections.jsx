import { useTranslation } from "react-i18next";
import { useOptionLabel } from "../../../i18n/optionLabels.js";
import { Input, Select, Textarea } from "../../../shared/components/Input.jsx";
import { FeaturesSelector } from "../../../shared/components/FeaturesSelector.jsx";
import { SearchableSelect } from "../../../shared/components/SearchableSelect.jsx";
import {
  LOCATION_DUBAI,
  LOCATION_USA_AUCTION,
} from "../../../shared/constants/locations.js";
import { CAR_COLOR_OPTIONS } from "../../../shared/constants/carColors.js";
import {
  formatSaleTime,
  kabulWallTimeToUtcIso,
} from "../../../shared/utils/saleTime.js";
import {
  EXPENSE_GROUPS,
  computeExpenseTotals,
} from "../../../shared/utils/expenseTotals.js";
import { formatPrice } from "../../../shared/utils/format.js";

// Copart title types   the backend enum (Backend/src/models/car.model.js).
// The values are stored exactly as listed; only the labels are translated
// (options: titleType.* via useOptionLabel). Hardcoded here because the
// options endpoint does not serve them.
const TITLE_TYPE_OPTIONS = [
  "clean",
  "salvage",
  "rebuilt",
  "junk",
  "parts_only",
];

// Auction providers   the backend enum (Backend/src/models/car.model.js).
// Same pattern as TITLE_TYPE_OPTIONS: values stored exactly as listed,
// labels translated (options: auctionProvider.* via useOptionLabel).
const AUCTION_PROVIDER_OPTIONS = ["copart", "iaai", "other"];

// Engine cylinder counts offered in Specifications. Stored as a number
// (Backend/src/models/car.model.js `cylinders`); the dropdown shows the
// count itself, so no translated labels are needed.
const CYLINDER_OPTIONS = ["2", "3", "4", "5", "6", "8", "10", "12"];

// City choices when the Location is Dubai (the seven emirates). The English
// value is stored in `city` exactly as listed; only the label is translated
// (options: city.* via useOptionLabel). Every other location keeps the
// free-text City input.
const UAE_CITY_OPTIONS = [
  "Dubai",
  "Abu Dhabi",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
];

/**
 * ListingFormSections   every vehicle-detail field of a listing (location
 * first, then core, specs, features, seller). Shared by Create Listing and
 * Edit Vehicle so the two forms always offer the same fields, options and
 * behaviour. Images are NOT part of this component: they are handled
 * differently when creating (upload) vs. editing (existing image manager).
 *
 * Location is the FIRST section: the rest of the form only renders once a
 * location is selected (Create defaults the location to Herat, so the
 * sections show immediately there). A "USA Auction Cars" listing shows
 * the Auction Information + Estimated Expenses sections instead of the
 * Features selector and Seller Information sections.
 */
export const ListingFormSections = ({
  form,
  setForm,
  fieldErrors,
  setFieldErrors,
  options,
  optionsLoading,
  onPriceManualEdit,
  // Create Listing only: render Color as a dropdown of the 60 standard
  // colours. Edit Listing does not pass this, so its Color field stays
  // the free-text input it has always been.
  colorAsDropdown = false,
}) => {
  const { t } = useTranslation("admin");
  const label = useOptionLabel();

  const isUsa = form.province === LOCATION_USA_AUCTION;
  const hasLocation = Boolean(form.province?.trim());

  const updateField = (key) => (e) => {
    setForm((prev) => ({
      ...prev,
      [key]: e.target.value,
    }));

    setFieldErrors((prev) => ({
      ...prev,
      [key]: undefined,
    }));
  };

  // Changing Location to or from Dubai swaps the City field between the
  // emirate dropdown and the free-text input, so a city picked/typed for
  // the other kind of location is cleared instead of being saved as-is.
  const updateLocation = (e) => {
    const province = e.target.value;
    setForm((prev) => ({
      ...prev,
      province,
      city:
        province === LOCATION_DUBAI || prev.province === LOCATION_DUBAI
          ? UAE_CITY_OPTIONS.includes(prev.city) && province === LOCATION_DUBAI
            ? prev.city
            : ""
          : prev.city,
    }));
    setFieldErrors((prev) => ({ ...prev, province: undefined }));
  };

  const updatePrice = (e) => {
    updateField("price")(e);
    onPriceManualEdit?.();
  };

  const updateBrand = (event) => {
    setForm((prev) => ({
      ...prev,
      brand: event.target.value,
      model: "",
    }));

    setFieldErrors((prev) => ({
      ...prev,
      brand: undefined,
      model: undefined,
    }));
  };

  const updateModel = (model) => {
    setForm((prev) => ({ ...prev, model }));
    setFieldErrors((prev) => ({ ...prev, model: undefined }));
  };

  // One expense amount: an empty input means 0 (the backend stores
  // numbers, min 0), so the field shows blank instead of a "0" the admin
  // has to delete before typing.
  const updateExpense = (group, field) => (e) => {
    const raw = e.target.value;
    const value = raw === "" ? 0 : Number(raw);
    setForm((prev) => ({
      ...prev,
      expenses: {
        ...(prev.expenses ?? {}),
        [group]: {
          ...(prev.expenses?.[group] ?? {}),
          [field]: Number.isFinite(value) ? value : 0,
        },
      },
    }));

    setFieldErrors((prev) => ({
      ...prev,
      expenses: {
        ...(prev.expenses ?? {}),
        [group]: {
          ...(prev.expenses?.[group] ?? {}),
          [field]: undefined,
        },
      },
    }));
  };

  const updateExpenseNotes = (e) => {
    const value = e.target.value;
    setForm((prev) => ({
      ...prev,
      expenses: { ...(prev.expenses ?? {}), expenseNotes: value },
    }));
    setFieldErrors((prev) => ({ ...prev, expenseNotes: undefined }));
  };

  const totals = computeExpenseTotals(form.expenses ?? {});
  const saleTimePreview =
    form.saleTime && kabulWallTimeToUtcIso(form.saleTime)
      ? formatSaleTime(kabulWallTimeToUtcIso(form.saleTime))
      : "";

  return (
    <>
      {/* ==================== LOCATION ==================== */}

      <section className="glass-panel rounded-premium-lg p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-bone">
          {t("create.sections.location")}
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          {/* LOCATION DROPDOWN   Afghan provinces/cities plus the
                "Dubai Cars" / "On The Way" / "USA Auction Cars" special
                categories, grouped so admins can tell them apart at a
                glance. Both groups are still the same underlying
                `province` field (see
                Backend/src/constants/car.constants.js LOCATIONS). */}
          <Select
            label={t("create.fields.location")}
            required
            value={form.province}
            onChange={updateLocation}
            error={fieldErrors.province}
            disabled={optionsLoading}
          >
            <option value="">
              {optionsLoading
                ? t("create.select.loadingLocations")
                : t("create.select.location")}
            </option>
            {(options?.locationGroups?.specialLocations?.length ?? 0) > 0 && (
              <optgroup label={t("create.select.categories")}>
                {options.locationGroups.specialLocations.map((v) => (
                  <option key={v} value={v}>
                    {label("province", v)}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={t("create.select.provinces")}>
              {(
                options?.locationGroups?.provinces ??
                options?.provinces ??
                []
              ).map((v) => (
                <option key={v} value={v}>
                  {label("province", v)}
                </option>
              ))}
            </optgroup>
          </Select>

          {form.province === LOCATION_DUBAI ? (
            <Select
              label={t("create.fields.city")}
              value={form.city}
              onChange={updateField("city")}
            >
              <option value="">{t("create.select.city")}</option>
              {UAE_CITY_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {label("city", v)}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              label={t("create.fields.city")}
              placeholder={t("create.fields.cityPlaceholder")}
              value={form.city}
              onChange={updateField("city")}
            />
          )}
        </div>
      </section>

      {hasLocation && (
        <>
          {/* ==================== CORE DETAILS ==================== */}

          <section className="glass-panel rounded-premium-lg p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-bone">
              {t("create.sections.core")}
            </h2>

            <Input
              label={t("create.fields.title")}
              required
              placeholder={t("create.fields.titlePlaceholder")}
              value={form.title}
              onChange={updateField("title")}
              error={fieldErrors.title}
            />

            <div className="grid sm:grid-cols-2 gap-4">
              {/* MAKE DROPDOWN (stored in the `brand` field) */}
              <Select
                label={t("create.fields.brand")}
                required
                value={form.brand}
                onChange={updateBrand}
                error={fieldErrors.brand}
                disabled={optionsLoading}
              >
                <option value="">
                  {optionsLoading
                    ? t("create.select.loadingBrands")
                    : t("create.select.brand")}
                </option>
                {(options?.brands ?? []).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>

              <SearchableSelect
                id="listing-model"
                label={t("create.fields.model")}
                required
                value={form.model}
                onChange={updateModel}
                options={(options?.modelsByBrand?.[form.brand] ?? []).map(
                  (model) => ({ value: model, label: model }),
                )}
                placeholder={
                  form.brand
                    ? t("create.select.model")
                    : t("create.select.brandFirst")
                }
                disabled={!form.brand}
                disabledLabel={t("create.select.brandFirst")}
                error={fieldErrors.model}
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              {/* YEAR DROPDOWN */}
              <Select
                label={t("create.fields.year")}
                required
                value={form.year}
                onChange={updateField("year")}
                error={fieldErrors.year}
                disabled={optionsLoading}
              >
                <option value="">
                  {optionsLoading
                    ? t("create.select.loadingYears")
                    : t("create.select.year")}
                </option>
                {(options?.years ?? []).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>

              {/* Price + currency are hidden for USA Auction Cars: the price
                is auto-filled from the estimated total (see
                CreateListingPage) and USA cars have no currency choice. */}
              {!isUsa && (
                <Input
                  label={t("create.fields.price")}
                  type="number"
                  required
                  placeholder="1500000"
                  value={form.price}
                  onChange={updatePrice}
                  error={fieldErrors.price}
                />
              )}

              {/* CURRENCY DROPDOWN   spec requirement #2: price and currency
                are stored separately (see Backend/src/models/car.model.js)
                and only combined at display time (shared/utils/format.js). */}
              {!isUsa && (
                <Select
                  label={t("create.fields.currency")}
                  value={form.currency}
                  onChange={updateField("currency")}
                  error={fieldErrors.currency}
                >
                  {(options?.currencies ?? []).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.symbol} {c.code}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <Input
              label={t("create.fields.vin")}
              dir="ltr"
              placeholder="1HGCM82633A004352"
              hint={t("create.fields.vinHint")}
              value={form.vin}
              onChange={updateField("vin")}
              error={fieldErrors.vin}
            />
          </section>

          {/* ==================== SPECIFICATIONS ==================== */}

          <section className="glass-panel rounded-premium-lg p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-bone">
              {t("create.sections.specs")}
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label={t("create.fields.mileage")}
                type="number"
                placeholder="30000"
                value={form.mileage}
                onChange={updateField("mileage")}
                error={fieldErrors.mileage}
              />

              {/* MILEAGE UNIT   spec requirement #4: stored separately from
                the numeric mileage (never "85000 km" as one string). */}
              <Select
                label={t("create.fields.unit")}
                value={form.mileageUnit}
                onChange={updateField("mileageUnit")}
              >
                {(options?.mileageUnits ?? ["km", "miles"]).map((u) => (
                  <option key={u} value={u}>
                    {label("mileageUnit", u)}
                  </option>
                ))}
              </Select>
            </div>

            {/* ENGINE + CYLINDERS   USA cars use a free-text engine type
              (e.g. "2.5L 4"); normal cars keep the engine-size dropdown.
              Cylinders is the same dropdown for every location. */}
            <div className="grid sm:grid-cols-2 gap-4">
              {isUsa ? (
                <Input
                  label={t("create.fields.engineType")}
                  placeholder="2.5L 4"
                  maxLength={120}
                  value={form.engineType ?? ""}
                  onChange={updateField("engineType")}
                  error={fieldErrors.engineType}
                />
              ) : (
                <Select
                  label={t("create.fields.engine")}
                  value={form.engineCC}
                  onChange={updateField("engineCC")}
                  error={fieldErrors.engineCC}
                  disabled={optionsLoading}
                >
                  <option value="">
                    {optionsLoading
                      ? t("create.select.loadingEngines")
                      : t("create.select.engine")}
                  </option>
                  {(options?.engineCC ?? []).map((v) => (
                    <option key={v} value={v}>
                      {t("specs.engineCc", { ns: "catalog", value: v })}
                    </option>
                  ))}
                </Select>
              )}

              <Select
                label={t("create.fields.cylinders")}
                value={form.cylinders ?? ""}
                onChange={updateField("cylinders")}
                error={fieldErrors.cylinders}
              >
                <option value="">{t("create.select.cylinders")}</option>
                {CYLINDER_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>

            {/* TITLE TYPE + INTERIOR COLOR (USA only)   moved here from
              Auction Information so the Specifications section holds every
              vehicle attribute. */}
            {isUsa && (
              <div className="grid sm:grid-cols-2 gap-4">
                <Select
                  label={t("create.fields.titleType")}
                  value={form.titleType ?? ""}
                  onChange={updateField("titleType")}
                  error={fieldErrors.titleType}
                >
                  <option value="">{t("create.select.titleType")}</option>

                  {TITLE_TYPE_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {label("titleType", v)}
                    </option>
                  ))}
                </Select>

                <Input
                  label={t("create.fields.interiorColor")}
                  maxLength={120}
                  value={form.interiorColor ?? ""}
                  onChange={updateField("interiorColor")}
                  error={fieldErrors.interiorColor}
                />
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <Select
                label={t("create.fields.fuelType")}
                value={form.fuelType}
                onChange={updateField("fuelType")}
              >
                <option value="">{t("create.select.fuelType")}</option>

                {(options?.fuelTypes ?? []).map((v) => (
                  <option key={v} value={v}>
                    {label("fuelType", v)}
                  </option>
                ))}
              </Select>

              <Select
                label={t("create.fields.bodyType")}
                value={form.bodyType}
                onChange={updateField("bodyType")}
              >
                <option value="">{t("create.select.bodyType")}</option>

                {(options?.bodyTypes ?? []).map((v) => (
                  <option key={v} value={v}>
                    {label("bodyType", v)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Select
                label={t("create.fields.transmission")}
                value={form.transmission}
                onChange={updateField("transmission")}
              >
                <option value="">{t("create.select.transmission")}</option>

                {(options?.transmissions ?? []).map((v) => (
                  <option key={v} value={v}>
                    {label("transmission", v)}
                  </option>
                ))}
              </Select>

              {/* Condition is hidden for USA Auction Cars (the title type
                carries that information instead). */}
              {!isUsa && (
                <Select
                  label={t("create.fields.condition")}
                  value={form.condition}
                  onChange={updateField("condition")}
                >
                  <option value="">{t("create.select.condition")}</option>

                  {(options?.conditions ?? []).map((v) => (
                    <option key={v} value={v}>
                      {label("condition", v)}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {colorAsDropdown ? (
                <Select
                  label={
                    isUsa
                      ? t("create.fields.exteriorColor")
                      : t("create.fields.color")
                  }
                  value={form.color}
                  onChange={updateField("color")}
                >
                  <option value="">{t("create.select.color")}</option>

                  {CAR_COLOR_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {label("color", v)}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  label={
                    isUsa
                      ? t("create.fields.exteriorColor")
                      : t("create.fields.color")
                  }
                  placeholder={t("create.fields.colorPlaceholder")}
                  value={form.color}
                  onChange={updateField("color")}
                />
              )}

              {/* Imported Date is hidden for USA Auction Cars. */}
              {!isUsa && (
                <Input
                  label={t("create.fields.importedDate")}
                  type="date"
                  value={form.importedDate}
                  onChange={updateField("importedDate")}
                />
              )}
            </div>

            <Textarea
              label={t("create.fields.description")}
              placeholder={t("create.fields.descriptionPlaceholder")}
              value={form.description}
              onChange={updateField("description")}
              error={fieldErrors.description}
              hint={`${form.description.length} / 2000`}
            />
          </section>

          {/* ==================== AUCTION INFORMATION (USA only) ==================== */}

          {isUsa && (
            <section className="glass-panel rounded-premium-lg p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-bone">
                {t("create.sections.auction")}
              </h2>

              <Input
                label={t("create.fields.saleTime")}
                type="datetime-local"
                value={form.saleTime}
                onChange={updateField("saleTime")}
                error={fieldErrors.saleTime}
                hint={t("create.hints.saleTimeHint")}
              />
              {saleTimePreview && (
                <p className="text-sm text-ash">
                  {t("create.hints.saleTimePreview")}{" "}
                  <span className="font-medium text-bone" dir="ltr">
                    {saleTimePreview}
                  </span>
                </p>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label={t("create.fields.lotNumber")}
                  placeholder="12345678"
                  maxLength={40}
                  value={form.lotNumber}
                  onChange={updateField("lotNumber")}
                  error={fieldErrors.lotNumber}
                />

                <Input
                  label={t("create.fields.directLink")}
                  type="url"
                  dir="ltr"
                  placeholder="https://www.copart.com/lot/12345678"
                  hint={t("create.hints.directLinkHint")}
                  value={form.directLink}
                  onChange={updateField("directLink")}
                  error={fieldErrors.directLink}
                />
              </div>

              {/* Auction provider + address. Title Type, Engine Type and
              Interior Color now live in Specifications above. */}
              <div className="grid sm:grid-cols-2 gap-4">
                <Select
                  label={t("create.fields.auctionProvider")}
                  value={form.auctionProvider ?? ""}
                  onChange={updateField("auctionProvider")}
                  error={fieldErrors.auctionProvider}
                >
                  <option value="">{t("create.select.auctionProvider")}</option>

                  {AUCTION_PROVIDER_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {label("auctionProvider", v)}
                    </option>
                  ))}
                </Select>

                <Input
                  label={t("create.fields.address")}
                  dir="ltr"
                  placeholder="1234 W Mockingbird Ln, Dallas, TX 75201"
                  maxLength={200}
                  value={form.address ?? ""}
                  onChange={updateField("address")}
                  error={fieldErrors.address}
                />
              </div>
            </section>
          )}

          {/* ==================== ESTIMATED EXPENSES (USA only) ==================== */}

          {isUsa && (
            <section className="glass-panel rounded-premium-lg p-5 sm:p-6 space-y-6">
              <div>
                <h2 className="font-display text-lg font-semibold text-bone">
                  {t("create.sections.expenses")}
                </h2>
                <p className="mt-1.5 text-xs text-ash">
                  {t("create.hints.expensesHint")}
                </p>
              </div>

              {Object.entries(EXPENSE_GROUPS).map(([group, fields]) => {
                const groupTotal = fields.reduce(
                  (sum, field) =>
                    sum + (Number(form.expenses?.[group]?.[field]) || 0),
                  0,
                );
                return (
                  <div key={group} className="space-y-4">
                    <div className="flex items-baseline justify-between gap-3 border-b border-card pb-2">
                      <h3 className="text-sm font-semibold text-bone">
                        {t(`create.expenseGroups.${group}`)}
                      </h3>
                      <span className="font-mono text-sm font-semibold text-brass-dark">
                        {formatPrice(groupTotal, "USD")}
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      {fields.map((field) => {
                        const amount =
                          Number(form.expenses?.[group]?.[field]) || 0;
                        return (
                          <Input
                            key={field}
                            label={t(`create.expenseFields.${field}`)}
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={amount === 0 ? "" : amount}
                            onChange={updateExpense(group, field)}
                            error={fieldErrors.expenses?.[group]?.[field]}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <Textarea
                label={t("create.fields.expenseNotes")}
                maxLength={500}
                value={form.expenses?.expenseNotes ?? ""}
                onChange={updateExpenseNotes}
                error={fieldErrors.expenseNotes}
                hint={`${(form.expenses?.expenseNotes ?? "").length} / 500`}
              />

              <div className="space-y-2 border-t border-card pt-4">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-ash">
                    {t("create.totals.totalCopart")}
                  </span>
                  <span className="font-mono font-medium text-bone">
                    {formatPrice(totals.totalCopart, "USD")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-ash">
                    {t("create.totals.totalUsaTransport")}
                  </span>
                  <span className="font-mono font-medium text-bone">
                    {formatPrice(totals.totalUsaTransport, "USD")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-ash">
                    {t("create.totals.totalAfghanistan")}
                  </span>
                  <span className="font-mono font-medium text-bone">
                    {formatPrice(totals.totalAfghanistan, "USD")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-ash">
                    {t("create.totals.totalOther")}
                  </span>
                  <span className="font-mono font-medium text-bone">
                    {formatPrice(totals.totalOther, "USD")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-card pt-3">
                  <span className="font-display text-base font-semibold text-bone">
                    {t("create.totals.totalEstimatedCost")}
                  </span>
                  <span className="font-mono text-base font-semibold text-brass-dark">
                    {formatPrice(totals.totalEstimatedCost, "USD")}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* ==================== FEATURES ==================== */}

          {!isUsa && (
            <section className="glass-panel rounded-premium-lg p-5 sm:p-6">
              <FeaturesSelector
                featureGroups={options?.featureGroups ?? []}
                selected={form.features}
                onChange={(features) =>
                  setForm((prev) => ({ ...prev, features }))
                }
              />
            </section>
          )}

          {/* ==================== SELLER INFORMATION ==================== */}
          {/* Spec requirement #1: seller info now belongs to the individual
            listing, not the admin's profile   so different vehicles can
            list different sellers. */}
          {!isUsa && (
            <section className="glass-panel rounded-premium-lg p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-bone">
                {t("create.sections.seller")}
              </h2>

              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label={t("create.fields.phone")}
                  type="tel"
                  placeholder="+93 70 123 4567"
                  hint={t("create.fields.phoneHint")}
                  value={form.sellerPhone}
                  onChange={updateField("sellerPhone")}
                  error={fieldErrors.sellerPhone}
                />
                <Input
                  label={t("create.fields.whatsapp")}
                  type="tel"
                  placeholder="+93 70 123 4567"
                  hint={t("create.fields.whatsappHint")}
                  value={form.sellerWhatsapp}
                  onChange={updateField("sellerWhatsapp")}
                  error={fieldErrors.sellerWhatsapp}
                />
              </div>

              <Input
                label={t("create.fields.sellerLocation")}
                placeholder={t("create.fields.sellerLocationPlaceholder")}
                value={form.sellerLocation}
                onChange={updateField("sellerLocation")}
                error={fieldErrors.sellerLocation}
              />
            </section>
          )}
        </>
      )}
    </>
  );
};
