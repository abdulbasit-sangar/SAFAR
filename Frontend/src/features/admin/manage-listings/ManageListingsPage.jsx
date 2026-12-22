
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "../../../shared/hooks/useAsyncData.js";
import { useCarOptions } from "../../../shared/hooks/useCarOptions.js";
import {
  resolveImageLimits,
  countValidImages,
  getPublishStatus,
  getPublishMessages,
} from "../../../shared/utils/imageRules.js";
import {
  deleteCar,
  fetchAdminCars,
  toggleFeatureCar,
  toggleHideCar,
  toggleSoldCar,
  updateCarFeatures,
  reviewCar,
} from "../../../services/cars/carsApi.js";
import { AdminCarRow } from "./AdminCarRow.jsx";
import { EditFeaturesModal } from "./EditFeaturesModal.jsx";
import { ManageImagesModal } from "./ManageImagesModal.jsx";
import { Button } from "../../../shared/components/Button.jsx";
import { Input, Select } from "../../../shared/components/Input.jsx";
import { SortSelect } from "../../../shared/components/SortSelect.jsx";
import { Pagination } from "../../../shared/components/Pagination.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { EmptyState } from "../../../shared/components/EmptyState.jsx";
import { Skeleton } from "../../../shared/components/Skeleton.jsx";
import {
  CarFrontIcon,
  CarSilhouetteIcon,
  FilterIcon,
  SlidersIcon,
} from "../../../shared/components/icons.jsx";
import { useToast } from "../../../store/ui/ToastContext.jsx";
import { useAuth } from "../../../store/auth/AuthContext.jsx";
import { areaPath } from "../../../shared/utils/areaPath.js";
import { parseApiError } from "../../../services/api/client.js";
import { useOptionLabel } from "../../../i18n/optionLabels.js";

const LIMIT = 10;

export default function ManageListingsPage({
  fixedProvince = "",
  fixedTitle = "",
}) {
  const { t } = useTranslation("admin");
  const { t: tCommon } = useTranslation();
  const toast = useToast();
  const { admin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const optionLabel = useOptionLabel();

  const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
  const sort = searchParams.get("sort") || "newest";
  const keyword = searchParams.get("keyword") || "";
  const status = searchParams.get("status") || "all";
  // A fixed province forces the view (admin USA Auction Cars page); the
  // URL param is ignored then. Otherwise the Location filter drives it.
  const province = fixedProvince || searchParams.get("province") || "";
  const pageTitle = fixedProvince ? fixedTitle : t("listings.title");
  const filtersActive =
    Boolean(keyword) || status !== "all" || Boolean(province);

  const [filtersOpen, setFiltersOpen] = useState(() => filtersActive);
  const [keywordInput, setKeywordInput] = useState(keyword);

  const fetcher = useCallback(
    () =>
      fetchAdminCars({
        page,
        limit: LIMIT,
        sort,
        keyword: keyword || undefined,
        status: status === "all" ? undefined : status,
        // A location filter selects that location; with no location the
        // default Manage Listings view shows ordinary listings only (USA
        // Auction Cars live in their own admin view).
        ...(province ? { province } : { excludeUsa: true }),
      }),
    [page, sort, keyword, status, province],
  );

  const { data, loading, error, refetch } = useAsyncData(fetcher, [
    page,
    sort,
    keyword,
    status,
    province,
  ]);

  const { options } = useCarOptions();
  const imageLimits = resolveImageLimits(options?.imageLimits);

  const [cars, setCars] = useState([]);
  const [pendingId, setPendingId] = useState(null);
  const [editingFeaturesCar, setEditingFeaturesCar] = useState(null);
  const [savingFeatures, setSavingFeatures] = useState(false);
  const [managingImagesCar, setManagingImagesCar] = useState(null);

  useEffect(() => {
    if (data?.cars) {
      setCars(
        data.cars.map((car) => ({
          ...car,
          isHidden: car.isHidden ?? false,
        })),
      );
    }
  }, [data]);

  const updateParams = (next) => {
    const params = new URLSearchParams(searchParams);

    Object.entries(next).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });

    setSearchParams(params);
  };

  const clearFilters = () => {
    setKeywordInput("");
    updateParams({ keyword: null, status: null, province: null, page: null });
  };

  // Keep the search box in sync with the URL (e.g. back/forward navigation).
  useEffect(() => {
    setKeywordInput(keyword);
  }, [keyword]);

  // Debounced: typing updates the URL (and refetches) 400ms after the
  // last keystroke instead of on every character.
  useEffect(() => {
    const id = setTimeout(() => {
      if (keywordInput.trim() !== keyword) {
        updateParams({
          keyword: keywordInput.trim() || null,
          page: null,
        });
      }
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keywordInput]);

  const handleToggleFeatured = async (car) => {
    setPendingId({ id: car._id, action: "feature" });

    try {
      const updated = await toggleFeatureCar(car._id);

      setCars((previous) =>
        previous.map((item) =>
          item._id === car._id
            ? { ...item, featured: updated.featured }
            : item,
        ),
      );

      toast.success(
        updated.featured
          ? t("listings.markedFeatured")
          : t("listings.removedFeatured"),
      );
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setPendingId(null);
    }
  };

  const handleToggleHide = async (car) => {
    if (car.isHidden) {
      const status = getPublishStatus(
        countValidImages(car.images),
        imageLimits,
      );

      if (!status.canPublish) {
        const messages = getPublishMessages(t, status);
        toast.error(
          `${messages.requirementMessage} ${messages.missingMessage}`,
        );
        return;
      }
    }

    setPendingId({ id: car._id, action: "hide" });

    try {
      const updated = await toggleHideCar(car._id);

      setCars((previous) =>
        previous.map((item) =>
          item._id === car._id
            ? { ...item, isHidden: updated.isHidden }
            : item,
        ),
      );

      toast.success(
        updated.isHidden
          ? t("listings.hiddenToast")
          : t("listings.visibleToast"),
      );
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setPendingId(null);
    }
  };

  const handleDelete = async (car) => {
    const confirmed = window.confirm(
      t("listings.confirmDelete", {
        title: car.title || t("listings.untitled"),
      }),
    );

    if (!confirmed) return;

    setPendingId({ id: car._id, action: "delete" });

    try {
      await deleteCar(car._id);
      setCars((previous) =>
        previous.filter((item) => item._id !== car._id),
      );
      toast.success(t("listings.deleted"));
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setPendingId(null);
    }
  };

  const handleToggleSold = async (car) => {
    setPendingId({ id: car._id, action: "sold" });

    try {
      const updated = await toggleSoldCar(car._id);

      setCars((previous) =>
        previous.map((item) =>
          item._id === car._id
            ? { ...item, isSold: updated.isSold }
            : item,
        ),
      );

      toast.success(
        updated.isSold
          ? t("listings.markedSold")
          : t("listings.markedAvailable"),
      );
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setPendingId(null);
    }
  };

  const handleSaveFeatures = async (car, features) => {
    setSavingFeatures(true);

    try {
      const updated = await updateCarFeatures(car._id, features);

      setCars((previous) =>
        previous.map((item) =>
          item._id === car._id
            ? { ...item, features: updated.features }
            : item,
        ),
      );

      toast.success(t("listings.featuresUpdated"));
      setEditingFeaturesCar(null);
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setSavingFeatures(false);
    }
  };

  const handleImagesUpdated = (updated) => {
    setCars((previous) =>
      previous.map((item) =>
        item._id === updated._id
          ? { ...item, images: updated.images }
          : item,
      ),
    );

    setManagingImagesCar((previous) =>
      previous && previous._id === updated._id
        ? { ...previous, images: updated.images }
        : previous,
    );
  };

  // Admin listing review: approve publishes, reject needs a reason.
  const handleReview = async (car, decision) => {
    let reason = "";
    if (decision === "reject") {
      reason = window.prompt(t("listings.reviewRejectPrompt")) || "";
      if (!reason.trim()) {
        toast.error(t("listings.reviewReasonRequired"));
        return;
      }
    }
    setPendingId({ id: car._id, action: `review-${decision}` });
    try {
      const updated = await reviewCar(car._id, decision, reason.trim());
      setCars((previous) =>
        previous.map((item) =>
          item._id === car._id
            ? { ...item, reviewStatus: updated.reviewStatus, reviewReason: updated.reviewReason }
            : item,
        ),
      );
      toast.success(
        decision === "approve"
          ? t("listings.reviewApproved")
          : t("listings.reviewRejected"),
      );
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setPendingId(null);
    }
  };

  const handlePageChange = (nextPage) => {
    updateParams({ page: nextPage === 1 ? null : nextPage });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <main className="container-page min-w-0 py-6 sm:py-8 lg:py-10">
      <header className="mb-6 border-b border-card pb-5 sm:mb-8 sm:pb-6">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight text-bone sm:text-3xl">
              {pageTitle}
            </h1>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:gap-3 lg:flex lg:shrink-0 lg:items-center">
            <div className="relative h-11 min-w-0 lg:w-56 [&_select]:h-11 [&_select]:cursor-pointer [&_select]:!text-transparent [&_select]:hover:border-brass [&_option]:text-[#252722]">
              <SortSelect
                value={sort}
                onChange={(value) =>
                  updateParams({ sort: value, page: null })
                }
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 px-4"
              >
                <SlidersIcon className="h-4 w-4 shrink-0 text-icon-secondary" />
                <span className="truncate text-[13px] font-semibold text-bone sm:text-sm">
                  {tCommon("sort.label")}
                </span>
              </span>
            </div>

            <Button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              variant="secondary"
              size="md"
              className="h-11 w-full min-w-0 lg:w-56"
              aria-expanded={filtersOpen}
            >
              <FilterIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t("listings.filter")}</span>
              {filtersActive && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-brass"
                  aria-hidden="true"
                />
              )}
            </Button>
          </div>
        </div>
      </header>

      {filtersOpen && (
        <section
          aria-label={t("listings.filter")}
          className="mb-6 rounded-2xl border border-card bg-card p-4 sm:mb-8 sm:p-5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_200px_auto] lg:items-end">
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
              <Input
                type="search"
                value={keywordInput}
                onChange={(event) => setKeywordInput(event.target.value)}
                placeholder={t("listings.keywordPlaceholder")}
                aria-label={t("listings.keywordPlaceholder")}
              />
            </div>
            <Select
              value={status}
              onChange={(event) =>
                updateParams({
                  status:
                    event.target.value === "all" ? null : event.target.value,
                  page: null,
                })
              }
              aria-label={t("listings.filter")}
            >
              <option value="all">{t("listings.statusAll")}</option>
              <option value="available">
                {t("listings.statusAvailable")}
              </option>
              <option value="sold">{t("listings.statusSold")}</option>
              <option value="hidden">{t("listings.statusHidden")}</option>
              <option value="featured">{t("listings.statusFeatured")}</option>
              <option value="pending_review">{t("listings.statusPendingReview")}</option>
              <option value="rejected_review">{t("listings.statusRejectedReview")}</option>
            </Select>
            {!fixedProvince && (
              <Select
                value={province}
                onChange={(event) =>
                  updateParams({
                    province: event.target.value || null,
                    page: null,
                  })
                }
                aria-label={t("listings.locationAll")}
              >
                <option value="">{t("listings.locationAll")}</option>
                {(options?.locationGroups?.provinces ?? []).map((value) => (
                  <option key={value} value={value}>
                    {optionLabel("province", value)}
                  </option>
                ))}
                {(options?.locationGroups?.specialLocations ?? []).map(
                  (value) => (
                    <option key={value} value={value}>
                      {optionLabel("province", value)}
                    </option>
                  ),
                )}
              </Select>
            )}
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={clearFilters}
              disabled={!filtersActive}
              className="w-full lg:w-auto"
            >
              {t("listings.clearFilters")}
            </Button>
          </div>
        </section>
      )}

      {error ? (
        <div className="rounded-2xl border border-card bg-card p-4 sm:p-6">
          <ErrorState onRetry={refetch} />
        </div>
      ) : loading ? (
        <div className="space-y-3 sm:space-y-4" aria-busy="true">
          {Array.from({ length: 5 }).map((_, index) => (
<div
  key={index}
  className="flex items-center gap-3 rounded-2xl border border-card bg-card p-3 sm:gap-4 sm:p-4"
>
  <Skeleton className="h-14 w-14 shrink-0 rounded-full sm:h-16 sm:w-16" />

  <div className="flex min-w-0 flex-1 flex-col gap-2">
    <Skeleton className="h-5 w-3/5 max-w-64" />
    <Skeleton className="h-4 w-2/5 max-w-40" />
    <div className="flex flex-wrap gap-1.5">
      <Skeleton className="h-5 w-16 rounded-sm" />
      <Skeleton className="h-5 w-16 rounded-sm" />
      <Skeleton className="h-5 w-16 rounded-sm" />
    </div>
  </div>

  <div className="flex shrink-0 items-center gap-1">
    <Skeleton className="h-9 w-9 rounded-full" />
    <Skeleton className="h-9 w-9 rounded-full" />
    <Skeleton className="h-9 w-9 rounded-full" />
  </div>
</div>

          ))}
        </div>
      ) : cars.length > 0 ? (
        <>
          <section
            aria-label={pageTitle}
            className="space-y-3 sm:space-y-4"
          >
            {cars.map((car) => (
              <AdminCarRow
                key={car._id}
                car={car}
                pending={
                  pendingId?.id === car._id ? pendingId.action : null
                }
                onToggleFeatured={handleToggleFeatured}
                onToggleHide={handleToggleHide}
                onToggleSold={handleToggleSold}
                onEditFeatures={setEditingFeaturesCar}
                onManageImages={setManagingImagesCar}
                onDelete={handleDelete}
                onReview={handleReview}
                imageLimits={imageLimits}
              />
            ))}
          </section>

          {data?.pagination && (
            <nav
              aria-label="Listings pagination"
              className="mt-6 overflow-x-auto border-t border-card pt-5 sm:mt-8 sm:pt-6"
            >
              <Pagination
                pagination={data.pagination}
                onPageChange={handlePageChange}
              />
            </nav>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-card bg-card px-4 py-10 sm:px-6 sm:py-14">
          {fixedProvince ? (
            <EmptyState
              icon={<CarFrontIcon className="h-8 w-8" />}
              title={t("listings.noCarsListedYet")}
            />
          ) : filtersActive ? (
            <EmptyState
              icon={<FilterIcon className="h-14 w-14" />}
              title={t("listings.noResultsTitle")}
              description={t("listings.noResultsDescription")}
              actionLabel={t("listings.clearFilters")}
              onAction={clearFilters}
            />
          ) : (
            <EmptyState
              icon={<CarSilhouetteIcon className="h-14 w-14" />}
              title={t("listings.emptyTitle")}
              description={t("listings.emptyDescription")}
              actionLabel={t("listings.emptyAction")}
              onAction={() => {
                window.location.href = areaPath(admin?.role, "/listings/create");
              }}
            />
          )}
        </div>
      )}

      <EditFeaturesModal
        car={editingFeaturesCar}
        onClose={() => setEditingFeaturesCar(null)}
        onSave={handleSaveFeatures}
        saving={savingFeatures}
      />

      <ManageImagesModal
        car={managingImagesCar}
        onClose={() => setManagingImagesCar(null)}
        onUpdated={handleImagesUpdated}
        limits={imageLimits}
      />
    </main>
  );
}
