import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CarCard, CarCardGrid } from "../../../shared/components/CarCard.jsx";
import { CarCardSkeleton } from "../../../shared/components/Skeleton.jsx";
import { EmptyState } from "../../../shared/components/EmptyState.jsx";
import { ErrorState } from "../../../shared/components/ErrorState.jsx";
import { BackToCarsButton } from "../../../shared/components/BackToCarsButton.jsx";
import { HeartIcon } from "../../../shared/components/icons.jsx";
import { useFavorites } from "../../../store/favorites/FavoritesContext.jsx";
import { fetchFavorites } from "../../../services/favorites/favoritesApi.js";

export default function FavoritesPage() {
  const { t } = useTranslation("catalog");
  const { favoriteIds, ready } = useFavorites();
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchFavorites()
      .then(({ cars }) => setCars(cars || []))
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reactive removal: when a heart is un-toggled anywhere (including on
  // this page's own cards), drop it from the local list immediately —
  // no refetch, no full page refresh (spec requirement #6).
  useEffect(() => {
    if (!ready) return;
    setCars((prev) => prev.filter((car) => favoriteIds.has(car._id)));
  }, [favoriteIds, ready]);

  return (
    <div className="container-listing pb-8 pt-[66px] sm:pb-10 sm:pt-[74px] lg:pt-[68px]">

      <BackToCarsButton className="mb-4" />

      <h1 className="font-display text-2xl font-semibold text-bone mb-6">
        {t("favorites.title")}
      </h1>

      {error ? (
        <ErrorState onRetry={load} />
      ) : loading ? (
        <CarCardGrid dense>
          {Array.from({ length: 4 }).map((_, i) => (
            <CarCardSkeleton key={i} premium />
          ))}
        </CarCardGrid>
      ) : cars.length ? (
        <CarCardGrid dense>
          {cars.map((car) => (
            <CarCard key={car._id} car={car} premium />
          ))}
        </CarCardGrid>
      ) : (
        <EmptyState
          compact
          icon={<HeartIcon className="h-6 w-6" />}
          title={t("favorites.emptyTitle")}
        />
      )}
    </div>
  );
}
