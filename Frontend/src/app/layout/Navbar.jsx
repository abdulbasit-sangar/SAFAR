import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useFavorites } from "../../store/favorites/FavoritesContext.jsx";
import { useEscapeKey } from "../../shared/hooks/useEscapeKey.js";
import {
  SearchIcon,
  MenuIcon,
  CloseIcon,
  HeartIcon,
  ChevronDownIcon,
  UserIcon,
  SignInIcon,
  SignUpIcon,
} from "../../shared/components/icons.jsx";
import { useSellerAuth } from "../../store/auth/AuthContext.jsx";
import {
  LOCATION_ON_THE_WAY,
  dubaiCarsPath,
  onTheWayPath,
  usaAuctionCarsPath,
} from "../../shared/constants/locations.js";
import { LanguageSwitcher } from "../../shared/components/LanguageSwitcher.jsx";
// Lazy so the auth forms stay out of the main bundle until a signed-out
// visitor actually opens Sign In / Sign Up.
const AuthModal = lazy(() =>
  import("../../features/auth/shared/AuthModal.jsx").then((module) => ({
    default: module.AuthModal,
  })),
);
import { ThemeToggle } from "../../shared/components/ThemeToggle.jsx";
import logoLight from "../../assets/safarLogo-Light.svg";
import logoDark from "../../assets/safarLogo-Dark.svg";

const FAVORITES_PATH = "/favorites";

const NAV_LINKS = [
  { to: "/listings", labelKey: "nav.allCars" },
  { to: "/imported-cars", labelKey: "nav.importedCars" },
  { to: "/usa-auction-cars", labelKey: "nav.usaAuctionCars" },
  { to: dubaiCarsPath(), labelKey: "nav.dubaiCars" },
];

const ON_THE_WAY_LINKS = [
  {
    to: onTheWayPath(LOCATION_ON_THE_WAY.AMERICA_TO_HERAT),
    labelKey: "nav.fromAmericaToHerat",
  },
  {
    to: onTheWayPath(LOCATION_ON_THE_WAY.DUBAI_TO_HERAT),
    labelKey: "nav.fromDubaiToHerat",
  },
];

const navLinkClass = ({ isActive }) =>
  clsx(
    // Full navbar height with the text vertically centred, so the
    // underline below sits flush with the navbar's lower line instead
    // of floating under the text.
    "relative inline-flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap text-sm lg:text-xs xl:text-[13px] 2xl:text-sm font-medium transition-colors",
    // Clean brand-blue underline aligned with the navbar's bottom
    // edge, identical on every desktop tab (CategoryNavLink and the
    // On the Way trigger both use this class). Inactive tabs keep the
    // bar at opacity 0 so the layout never shifts when the active tab
    // changes.
    "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brass after:transition-opacity after:duration-200",
    isActive
      ? "text-brass-dark after:opacity-100"
      : "text-ash hover:text-bone after:opacity-0",
  );

const mobileNavLinkClass = ({ isActive }) =>
  clsx(
    "flex items-center justify-start gap-2.5 rounded-xl px-4 py-3 text-[15px] font-medium tracking-tight transition-all duration-200",
    isActive
      ? "bg-brass/10 text-brass-dark"
      : "text-bone hover:bg-graphite-100 active:scale-[0.98]",
  );

const splitPath = (to) => {
  const [pathname, search = ""] = to.split("?");
  return { pathname, params: new URLSearchParams(search) };
};

const isCategoryActive = (location, to) => {
  const { pathname, params } = splitPath(to);

  if (location.pathname !== pathname) return false;

  const currentParams = new URLSearchParams(location.search);

  if ([...params.keys()].length === 0) {
    return !currentParams.get("province");
  }

  return [...params.entries()].every(
    ([key, value]) => currentParams.get(key) === value,
  );
};

const CategoryNavLink = ({ to, label, className, onClick }) => {
  const location = useLocation();
  const isActive = isCategoryActive(location, to);

  return (
    <Link to={to} className={className({ isActive })} onClick={onClick}>
      <span>{label}</span>
    </Link>
  );
};

const FavoritesBadge = ({ count, className }) => {
  if (!count) return null;

  return (
    <span
      className={clsx(
        "flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brass px-1 text-[10px] font-semibold leading-none text-graphite-950",
        className,
      )}
      aria-hidden="true"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
};

const FavoritesIconLink = ({ count }) => {
  const { t } = useTranslation("layout");

  return (
    <NavLink
      to={FAVORITES_PATH}
      aria-label={
        count ? t("nav.favoritesCount", { count }) : t("nav.favorites")
      }
      title={t("nav.favorites")}
      className={({ isActive }) =>
        clsx(
          "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-graphite-100 sm:h-10 sm:w-10 lg:h-9 lg:w-9",
          isActive ? "text-brass-dark" : "text-bone",
        )
      }
    >
      <HeartIcon
        className="h-5 w-5 lg:h-[18px] lg:w-[18px]"
        aria-hidden="true"
      />
      <FavoritesBadge count={count} className="absolute -end-0.5 -top-0.5" />
    </NavLink>
  );
};

const AccountLink = ({ drawer = false, onNavigate, onOpenAuth }) => {
  const { t } = useTranslation("layout");
  const { isAuthenticated } = useSellerAuth();
  // Logged-out Sign in / Sign up dropdown — same mechanism as
  // OnTheWayDropdown below. Hover/focus opens it on desktop; tapping
  // toggles it on touch screens. Clicking the Account icon itself
  // never navigates anywhere when logged out. Signed-in sellers and
  // the mobile drawer keep the plain link exactly as before.
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const location = useLocation();

  useEscapeKey(() => setOpen(false), open);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  if (drawer) {
    if (isAuthenticated) {
      return (
        <NavLink
          to="/seller/dashboard"
          className={mobileNavLinkClass}
          onClick={onNavigate}
        >
          <UserIcon className="h-5 w-5 shrink-0 text-current" aria-hidden="true" />
          <span>{t("nav.account")}</span>
        </NavLink>
      );
    }
    // Signed out: Sign In / Sign Up open the centered auth window
    // over the current page instead of navigating away.
    return (
      <>
        <button
          type="button"
          className={`${mobileNavLinkClass({ isActive: false })} w-full text-start`}
          onClick={() => {
            onNavigate?.();
            onOpenAuth?.("signIn");
          }}
        >
          <SignInIcon className="h-5 w-5 shrink-0 text-current" aria-hidden="true" />
          <span>{t("nav.signIn")}</span>
        </button>
        <button
          type="button"
          className={`${mobileNavLinkClass({ isActive: false })} w-full text-start`}
          onClick={() => {
            onNavigate?.();
            onOpenAuth?.("signUp");
          }}
        >
          <SignUpIcon className="h-5 w-5 shrink-0 text-current" aria-hidden="true" />
          <span>{t("nav.signUp")}</span>
        </button>
      </>
    );
  }

  const accountLink = (
    <NavLink
      to={isAuthenticated ? "/seller/dashboard" : "/seller/login"}
      aria-label={t("nav.account")}
      title={t("nav.account")}
      aria-haspopup={isAuthenticated ? undefined : "true"}
      aria-expanded={isAuthenticated ? undefined : open}
      onClick={
        isAuthenticated
          ? undefined
          : (event) => {
              // Never open an account window from the icon itself:
              // hover/focus shows the dropdown on desktop, a tap
              // toggles it on touch screens (no hover there).
              event.preventDefault();
              if (window.matchMedia?.("(hover: none)").matches) {
                setOpen((value) => !value);
              }
            }
      }
      className={({ isActive }) =>
        clsx(
          "flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors hover:bg-graphite-100 sm:h-10 lg:h-9",
          isActive ? "text-brass-dark" : "text-bone",
        )
      }
    >
      <UserIcon className="h-5 w-5 shrink-0 text-current lg:h-[18px] lg:w-[18px]" aria-hidden="true" />
      <span className="hidden xl:inline">{t("nav.account")}</span>
    </NavLink>
  );

  if (isAuthenticated) return accountLink;

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      {accountLink}

      <div
        className={clsx(
          "absolute end-0 top-full z-50 mt-1.5 w-44 origin-top rounded-xl glass-panel-strong p-1.5 shadow-xl transition-all duration-200 before:absolute before:inset-x-0 before:-top-2 before:h-2 before:content-['']",
          open
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none -translate-y-1 scale-95 opacity-0",
        )}
        role="menu"
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            onOpenAuth?.("signIn");
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-bone transition-colors hover:bg-graphite-100"
        >
          <SignInIcon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span>{t("nav.signIn")}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            onOpenAuth?.("signUp");
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-bone transition-colors hover:bg-graphite-100"
        >
          <SignUpIcon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span>{t("nav.signUp")}</span>
        </button>
      </div>
    </div>
  );
};

const OnTheWayDropdown = () => {
  const { t } = useTranslation("layout");
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const location = useLocation();

  // The tab shows the selected item's own name (e.g. "From America
  // to Herat") with the active underline; with neither selected it
  // shows "On the Way" inactive. Derived from the route, so refresh,
  // back/forward and deep links all show the right name.
  const activeLink = ON_THE_WAY_LINKS.find((link) =>
    isCategoryActive(location, link.to),
  );
  const isActive = Boolean(activeLink);

  useEscapeKey(() => setOpen(false), open);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  return (
    <div
      ref={containerRef}
      className="relative flex shrink-0 items-stretch"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className={navLinkClass({ isActive })}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className="max-w-[9rem] truncate xl:max-w-none">{activeLink ? t(activeLink.labelKey) : t("nav.onTheWay")}</span>
        <ChevronDownIcon
          className={clsx(
            "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      <div
        className={clsx(
          "absolute left-1/2 top-full z-50 mt-1.5 w-56 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl glass-panel-strong p-1.5 shadow-xl transition-all duration-200 origin-top before:absolute before:inset-x-0 before:-top-2 before:h-2 before:content-['']",
          open
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none -translate-y-1 scale-95 opacity-0",
        )}
        role="menu"
      >
        {ON_THE_WAY_LINKS.map((link) => (
          <CategoryNavLink
            key={link.to}
            to={link.to}
            label={t(link.labelKey)}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              clsx(
                "flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-brass/12 text-brass-dark"
                  : "text-bone hover:bg-graphite-100",
              )
            }
          />
        ))}
      </div>
    </div>
  );
};

const MobileOnTheWaySection = ({ onNavigate }) => {
  const { t } = useTranslation("layout");
  const [expanded, setExpanded] = useState(false);
  const location = useLocation();

  const activeLink = ON_THE_WAY_LINKS.find((link) =>
    isCategoryActive(location, link.to),
  );
  const isActive = Boolean(activeLink);

  return (
    <div>
      <button
        type="button"
        className={clsx(mobileNavLinkClass({ isActive }), "w-full")}
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span>{activeLink ? t(activeLink.labelKey) : t("nav.onTheWay")}</span>

        <ChevronDownIcon
          className={clsx(
            "ms-auto h-4 w-4 shrink-0 text-ash transition-transform duration-200",
            expanded && "rotate-180",
          )}
        />
      </button>

      <div
        className={clsx(
          "overflow-hidden transition-all duration-200",
          expanded ? "mt-1 max-h-40" : "max-h-0",
        )}
      >
        <div className="flex flex-col gap-1 ps-4">
          {ON_THE_WAY_LINKS.map((link) => (
            <CategoryNavLink
              key={link.to}
              to={link.to}
              label={t(link.labelKey)}
              onClick={onNavigate}
              className={({ isActive }) =>
                clsx(
                  "flex items-center rounded-xl px-4 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-brass/10 text-brass-dark"
                    : "text-ash hover:bg-graphite-100 hover:text-bone",
                )
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export const Navbar = () => {
  const { t } = useTranslation("layout");
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Centered Sign In / Sign Up window: null | "signIn" | "signUp".
  const [authMode, setAuthMode] = useState(null);
  const [keyword, setKeyword] = useState("");
  const searchInputRef = useRef(null);
  const navigate = useNavigate();
  const { favoriteIds } = useFavorites();
  const favoritesCount = favoriteIds?.size ?? 0;

  useEscapeKey(() => setOpen(false), open);
  useEscapeKey(() => setSearchOpen(false), searchOpen);

  useEffect(() => {
    if (!open && !searchOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open, searchOpen]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();

    const trimmed = keyword.trim();

    if (!trimmed) return;

    navigate(`/search?keyword=${encodeURIComponent(trimmed)}`);
    setSearchOpen(false);
    setOpen(false);
    setKeyword("");
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* Full-width navbar — edge to edge, no floating pill. */}
      <div className="glass-nav">
        <div className="container-listing flex h-[56px] items-start justify-between gap-2 pt-[10px] sm:h-[64px] sm:gap-3 sm:pt-[13px] lg:h-[58px] lg:gap-3 lg:pt-[12px]">
            {/* Logo */}
            <NavLink
              to="/"
              className="mt-1 flex shrink-0 items-center self-start lg:mt-0"
              onClick={() => setOpen(false)}
            >
              <img
                src={logoLight}
                alt={t("nav.logoAlt")}
                className="logo-light h-7 w-auto object-contain sm:h-8 lg:h-8 xl:h-9"
              />
              <img
                src={logoDark}
                alt={t("nav.logoAlt")}
                className="logo-dark h-7 w-auto object-contain sm:h-8 lg:h-8 xl:h-9"
              />
            </NavLink>

            {/* Desktop Navigation */}
            <nav className="hidden items-stretch justify-center gap-3 self-stretch lg:flex xl:gap-5 2xl:gap-6">
              {NAV_LINKS.map((link) =>
                link.to === "/" ? (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.end}
                    className={navLinkClass}
                  >
                    <span>{t(link.labelKey)}</span>
                  </NavLink>
                ) : (
                  <CategoryNavLink
                    key={link.to}
                    to={link.to}
                    label={t(link.labelKey)}
                    className={navLinkClass}
                  />
                ),
              )}

              <OnTheWayDropdown />
            </nav>

            {/* Search, Language, Account, Favorites, and Mobile Menu */}
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              {/* Desktop search field: constant width per breakpoint,
                  stepping down with the rest of the navbar so items
                  never merge or overlap at narrower widths. Submitting
                  reuses the existing search behaviour. */}
              <form
                onSubmit={handleSearchSubmit}
                className="relative me-1 hidden shrink-0 lg:block"
                role="search"
              >
                <label htmlFor="navbar-search-input" className="sr-only">
                  {t("nav.searchCars")}
                </label>
                <SearchIcon
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ash"
                  aria-hidden="true"
                />
                <input
                  id="navbar-search-input"
                  type="search"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder={t("nav.searchPlaceholder")}
                className="h-10 w-40 rounded-full border border-card bg-card ps-9 pe-3 text-sm text-bone outline-none transition-[border-color,box-shadow] duration-300 placeholder:text-ash/80 focus:border-brass focus:ring-2 focus:ring-brass/20 xl:w-64 2xl:w-96"
                />
              </form>

              <LanguageSwitcher />
              <ThemeToggle />

              <button
                type="button"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100 sm:h-10 sm:w-10 lg:hidden"
                aria-label={t("nav.searchVehicles")}
                onClick={() => setSearchOpen(true)}
              >
                <SearchIcon className="h-[18px] w-[18px]" />
              </button>

              <AccountLink onOpenAuth={setAuthMode} />

              <FavoritesIconLink count={favoritesCount} />

              <button
                type="button"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100 sm:h-10 sm:w-10 lg:hidden"
                aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
              >
                {open ? (
                  <CloseIcon className="h-5 w-5" />
                ) : (
                  <MenuIcon className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>
      </div>

      {/* Mobile Drawer Overlay */}
      <div
        className={clsx(
          "fixed inset-0 z-40 bg-graphite/45 transition-opacity duration-200 lg:hidden",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      {/* Mobile Slide-out Navigation */}
      <nav
        className={clsx(
          "fixed inset-y-0 end-0 z-50 flex h-dvh w-[min(82%,320px)] flex-col overflow-hidden glass-panel-strong transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden",
          open
            ? "translate-x-0 shadow-2xl"
            : "ltr:translate-x-full rtl:-translate-x-full",
        )}
        aria-label={t("nav.mobileNavigation")}
        aria-hidden={!open}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-card px-3 py-3 sm:px-4">
          <NavLink
            to="/"
            className="flex shrink-0 items-center"
            onClick={() => setOpen(false)}
            tabIndex={open ? 0 : -1}
          >
            <img
              src={logoLight}
              alt={t("nav.logoAlt")}
              className="logo-light h-8 w-auto object-contain"
            />
            <img
              src={logoDark}
              alt={t("nav.logoAlt")}
              className="logo-dark h-8 w-auto object-contain"
            />
          </NavLink>

          <button
            type="button"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100"
            aria-label={t("nav.closeMenu")}
            onClick={() => setOpen(false)}
            tabIndex={open ? 0 : -1}
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Drawer Content */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 sm:py-4">
          <div className="mt-1 flex flex-col gap-2">
            {NAV_LINKS.map((link) =>
              link.to === "/" ? (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={mobileNavLinkClass}
                  onClick={() => setOpen(false)}
                  tabIndex={open ? 0 : -1}
                >
                  <span>{t(link.labelKey)}</span>

                  <span
                    className="ms-auto inline-block text-ash rtl:-scale-x-100"
                    aria-hidden="true"
                  >
                    ↗
                  </span>
                </NavLink>
              ) : (
                <CategoryNavLink
                  key={link.to}
                  to={link.to}
                  label={t(link.labelKey)}
                  onClick={() => setOpen(false)}
                  className={mobileNavLinkClass}
                />
              ),
            )}

            <MobileOnTheWaySection
              onNavigate={() => setOpen(false)}
            />

            <AccountLink drawer onNavigate={() => setOpen(false)} onOpenAuth={setAuthMode} />
          </div>


        </div>
      </nav>

      {/* Search Modal Overlay */}
      <div
        className={clsx(
          "fixed inset-0 z-[60] flex items-center justify-center bg-graphite/55 px-3 backdrop-blur-sm transition-opacity duration-200 sm:px-4",
          searchOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
        onClick={() => setSearchOpen(false)}
        aria-hidden={!searchOpen}
      >
        <div
          className={clsx(
            "w-full max-w-md rounded-xl glass-panel-strong p-3 shadow-2xl transition-transform duration-200",
            searchOpen
              ? "translate-y-0 scale-100"
              : "translate-y-4 scale-[0.98]",
          )}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-ash">
              {t("nav.search")}
            </span>

            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100"
              aria-label={t("nav.closeSearch")}
              onClick={() => setSearchOpen(false)}
            >
              <CloseIcon className="h-[18px] w-[18px]" />
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2.5">
            <label htmlFor="global-search-input" className="sr-only">
              {t("nav.searchCars")}
            </label>

            <input
              id="global-search-input"
              ref={searchInputRef}
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={t("nav.searchPlaceholder")}
              className="h-10 w-full rounded-lg border border-card bg-white/80 px-4 text-sm text-bone outline-none transition focus:border-brass focus:ring-2 focus:ring-brass/20"
            />

            <button
              type="submit"
              className="h-10 w-full rounded-lg bg-brass text-sm font-semibold text-graphite-950 transition hover:bg-brass-dark"
            >
              {t("nav.search")}
            </button>
          </form>
        </div>
      </div>
      {authMode && (
        <Suspense fallback={null}>
          <AuthModal
            mode={authMode}
            onModeChange={setAuthMode}
            onClose={() => setAuthMode(null)}
          />
        </Suspense>
      )}
    </header>
  );
};
