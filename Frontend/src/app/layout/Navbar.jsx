import { useCallback, useEffect, useRef, useState } from "react";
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
  HomeIcon,
  PlusIcon,
  ChevronLeftIcon,
  SlidersIcon,
} from "../../shared/components/icons.jsx";
import { useAdminAuth, useSellerAuth } from "../../store/auth/AuthContext.jsx";
import {
  LOCATION_ON_THE_WAY,
  dubaiCarsPath,
  onTheWayPath,
  usaAuctionCarsPath,
} from "../../shared/constants/locations.js";
import { LanguageSwitcher } from "../../shared/components/LanguageSwitcher.jsx";
import { useAuthModal } from "../../features/auth/shared/AuthModalContext.jsx";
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

// Mobile top tab row (below lg only), in the approved order. Text
// only, no icons. Desktop keeps NAV_LINKS + OnTheWayDropdown above.
const MOBILE_TABS = [
  { to: "/", labelKey: "nav.home" },
  { to: "/listings", labelKey: "nav.allCars" },
  { to: "/imported-cars", labelKey: "nav.importedCars" },
  { to: dubaiCarsPath(), labelKey: "nav.dubaiCars" },
  { to: usaAuctionCarsPath(), labelKey: "nav.usaAuctionCars" },
];

// Routes that render FilterResultsPage, where the header Filter
// button opens that page's real Filter & Sort sheet in place.
const FILTER_PAGE_PATHS = [
  "/listings",
  "/imported-cars",
  "/dubai-cars",
  "/usa-auction-cars",
];
const isFilterPage = (pathname) =>
  FILTER_PAGE_PATHS.includes(pathname) ||
  pathname.startsWith("/on-the-way/");

// Tab-scoped search: the search bar searches only inside the
// currently selected category tab. Home (and any non-category page)
// keeps the original all-catalog search with no category parameter.
const SEARCH_CATEGORY_BY_PATH = {
  "/listings": "all",
  "/imported-cars": "imported",
  "/dubai-cars": "dubai",
  "/usa-auction-cars": "usa-auction",
};
const searchCategoryForPath = (pathname) =>
  pathname.startsWith("/on-the-way/")
    ? "on-the-way"
    : (SEARCH_CATEGORY_BY_PATH[pathname] ?? null);
const SEARCH_PLACEHOLDER_KEYS = {
  all: "nav.searchPlaceholderAll",
  imported: "nav.searchPlaceholderImported",
  dubai: "nav.searchPlaceholderDubai",
  "on-the-way": "nav.searchPlaceholderOnTheWay",
  "usa-auction": "nav.searchPlaceholderUsaAuction",
};

// Vehicle detail pages get a clean top bar with only a back arrow:
// every navbar row (logo/tabs/search/bottom tools) is hidden there.
const isDetailPage = (pathname) => /^\/cars\/[^/]+$/.test(pathname);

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

// Mobile bottom navigation item (below lg only): icon in a pill with
// the label under it, brand blue when active. Equal columns, labels
// truncate safely at 320px in every language.
const BottomNavItem = ({
  to,
  label,
  icon: Icon,
  isActive,
  onClick,
  ariaExpanded,
  badgeCount = 0,
}) => {
  const content = (
    <>
      <span
        className={clsx(
          "relative flex items-center justify-center rounded-full px-3 py-0 transition-colors",
          isActive && "bg-brass/15",
        )}
      >
        <Icon className="h-5 w-5 text-current" aria-hidden="true" />
        <FavoritesBadge
          count={badgeCount}
          className="absolute -end-1 -top-1.5 scale-90"
        />
      </span>
      <span className="max-w-full truncate whitespace-nowrap">{label}</span>
    </>
  );
  const className = clsx(
    "flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-[10px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass",
    isActive ? "text-brass-dark" : "text-ash hover:text-bone",
  );

  if (!to) {
    return (
      <button
        type="button"
        className={className}
        onClick={onClick}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={ariaExpanded}
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      to={to}
      className={className}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
    >
      {content}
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

const AccountLink = () => {
  const { openAuth } = useAuthModal();
  const { t } = useTranslation("layout");
  const { isAuthenticated } = useSellerAuth();
  // Logged-out Sign in / Sign up dropdown   same mechanism as
  // OnTheWayDropdown below. Hover/focus opens it on desktop; tapping
  // toggles it on touch screens. Clicking the Account icon itself
  // never navigates anywhere when logged out.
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

  const accountLink = (
    <NavLink
      to={isAuthenticated ? "/seller/dashboard" : "/"}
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
      <UserIcon
        className="h-5 w-5 shrink-0 text-current lg:h-[18px] lg:w-[18px]"
        aria-hidden="true"
      />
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
            openAuth("signIn");
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-bone transition-colors hover:bg-graphite-100"
        >
          <SignInIcon
            className="h-[18px] w-[18px] shrink-0"
            aria-hidden="true"
          />
          <span>{t("nav.signIn")}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            openAuth("signUp");
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-bone transition-colors hover:bg-graphite-100"
        >
          <SignUpIcon
            className="h-[18px] w-[18px] shrink-0"
            aria-hidden="true"
          />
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
        <span className="max-w-[9rem] truncate xl:max-w-none">
          {activeLink ? t(activeLink.labelKey) : t("nav.onTheWay")}
        </span>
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

export const Navbar = () => {
  const { t } = useTranslation("layout");
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const topNavRef = useRef(null);
  const tabsRef = useRef(null);
  const { openAuth } = useAuthModal();
  const sellerAuth = useSellerAuth();
  const adminAuth = useAdminAuth();
  const location = useLocation();
  // On the Way sheet state is tied to the current route, so it closes
  // by itself on any navigation (pick, back/forward, deep link).
  const routeKey = location.pathname + location.search;
  const [onTheWayState, setOnTheWayState] = useState({
    routeKey: "",
    open: false,
  });
  const onTheWayOpen =
    onTheWayState.open && onTheWayState.routeKey === routeKey;
  const setOnTheWayOpen = useCallback(
    (value) =>
      setOnTheWayState((prev) => ({
        routeKey,
        open:
          typeof value === "function"
            ? value(prev.open && prev.routeKey === routeKey)
            : value,
      })),
    [routeKey],
  );
  const navigate = useNavigate();
  const { favoriteIds } = useFavorites();
  const favoritesCount = favoriteIds?.size ?? 0;
  const detailPage = isDetailPage(location.pathname);
  const searchCategory = searchCategoryForPath(location.pathname);

  // Smart navbar visibility (YouTube-style): scrolling down hides the
  // top and bottom bars for more listing space, scrolling up reveals
  // them. A small accumulated-delta threshold prevents flicker from
  // tiny movements; the bars always show near the top of the page,
  // on route change, and while the drawer / On the Way sheet / a
  // modal is open or focus is inside the header (search typing).
  // Transform-only on fixed bars, so content never shifts.
  const [barsHidden, setBarsHidden] = useState(false);
  const scrollStateRef = useRef({ lastY: 0, accumulated: 0 });
  const interactionOpenRef = useRef(false);
  interactionOpenRef.current = open || onTheWayOpen;

  useEffect(() => {
    setBarsHidden(false);
    scrollStateRef.current = { lastY: window.scrollY, accumulated: 0 };
  }, [routeKey]);

  useEffect(() => {
    if (detailPage) return undefined;
    let rafId = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const y = window.scrollY;
        const state = scrollStateRef.current;
        const delta = y - state.lastY;
        state.lastY = y;
        if (y <= 80) {
          state.accumulated = 0;
          setBarsHidden(false);
          return;
        }
        if (
          interactionOpenRef.current ||
          document.body.style.overflow === "hidden" ||
          topNavRef.current?.contains(document.activeElement)
        ) {
          state.accumulated = 0;
          setBarsHidden(false);
          return;
        }
        // Reset the accumulator when direction changes, so only a
        // deliberate scroll in one direction toggles the bars.
        if (Math.sign(delta) !== Math.sign(state.accumulated)) {
          state.accumulated = 0;
        }
        state.accumulated += delta;
        if (state.accumulated > 24 && y > 140) {
          setBarsHidden(true);
          state.accumulated = 0;
        } else if (state.accumulated < -12) {
          setBarsHidden(false);
          state.accumulated = 0;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [detailPage]);

  useEscapeKey(() => setOpen(false), open);
  useEscapeKey(() => setOnTheWayOpen(false), onTheWayOpen);

  // On the Way sheet also closes on outside tap.
  useEffect(() => {
    if (!onTheWayOpen) return undefined;

    const handleOutside = (event) => {
      if (!topNavRef.current?.contains(event.target)) {
        setOnTheWayOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [onTheWayOpen, setOnTheWayOpen]);

  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // Keep the active top tab visible inside the scrollable tab row
  // (deep links to Dubai / USA Auction / On the Way start scrolled).
  useEffect(() => {
    tabsRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [routeKey]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();

    const trimmed = keyword.trim();

    if (!trimmed) return;

    const category =
      searchCategory ??
      (location.pathname === "/search"
        ? new URLSearchParams(location.search).get("category")
        : null);
    navigate(
      `/search?keyword=${encodeURIComponent(trimmed)}${
        category ? `&category=${encodeURIComponent(category)}` : ""
      }`,
    );
    setOpen(false);
    setKeyword("");
  };

  // Header Filter button: on a listing page it opens that page's
  // real Filter & Sort sheet in place; anywhere else it goes to All
  // Cars and opens the sheet there. Never a decorative button.
  const handleFilterClick = () => {
    setOnTheWayOpen(false);
    if (isFilterPage(location.pathname)) {
      window.dispatchEvent(new CustomEvent("safar:open-filters"));
    } else {
      navigate("/listings?openFilters=1");
    }
  };

  // Sell (bottom centre): no account -> Create Account first;
  // signed-in seller not verified -> verification step; verified
  // seller -> dashboard. A superadmin-only session goes to the
  // admin dashboard instead of the seller flow.
  const handleSellClick = () => {
    if (sellerAuth.isChecking || adminAuth.isChecking) return;
    if (sellerAuth.isAuthenticated) {
      navigate(
        sellerAuth.user?.verificationStatus === "verified"
          ? "/seller/dashboard"
          : "/seller/verification",
      );
    } else if (adminAuth.isAuthenticated) {
      navigate("/admin/dashboard");
    } else {
      openAuth("signUp");
    }
  };

  const handleAccountClick = () => {
    if (sellerAuth.isChecking || adminAuth.isChecking) return;
    if (sellerAuth.isAuthenticated) navigate("/seller/dashboard");
    else if (adminAuth.isAuthenticated) navigate("/admin/dashboard");
    else openAuth("signIn");
  };

  const onTheWayActive = ON_THE_WAY_LINKS.some((link) =>
    isCategoryActive(location, link.to),
  );
  // Selected top tab is covered with a fairly small glass pill:
  // translucent brand-blue tint, backdrop blur, hairline border and
  // a soft inner highlight + shadow. brass-dark adapts per theme
  // (#1d4ed8 light / #38bdf8 dark), so text stays readable in both.
  const mobileTabClass = (isActive) =>
    clsx(
      "relative my-[3px] flex h-[28px] shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 text-[12.5px] font-medium transition-all duration-200",
      isActive
        ? "border-brass/35 bg-brass/15 font-semibold text-brass-dark shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_14px_rgba(37,99,235,0.18)] backdrop-blur-md"
        : "border-transparent text-ash hover:text-bone",
    );

  // Detail back: history back preserves the previous tab, search,
  // filters, sort (all in the URL) and scroll position (restored by
  // ScrollRestoration). A direct/shared link has no in-app history,
  // so it falls back to All Cars instead of leaving the site.
  const handleDetailBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate("/listings");
  };

  if (detailPage) {
    return (
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="container-listing flex h-12 items-center">
          <button
            type="button"
            onClick={handleDetailBack}
            aria-label={t("details.back", { ns: "catalog" })}
            title={t("details.back", { ns: "catalog" })}
            className="flex h-10 w-10 items-center justify-center rounded-full glass-panel-strong text-bone shadow-md transition-colors hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            <ChevronLeftIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>
    );
  }

  return (
    <>
    {/* Fixed on every size (PublicLayout reserves the mobile height
        with a spacer), so smart-hide transform never shifts content. */}
    <header
      className={clsx(
        "fixed inset-x-0 top-0 z-50 transition-transform duration-300 ease-out motion-reduce:transition-none",
        barsHidden && !open && !onTheWayOpen
          ? "-translate-y-full"
          : "translate-y-0",
      )}
    >
      {/* Full-width navbar   edge to edge, no floating pill. */}
      <div ref={topNavRef} className="glass-nav relative">
        <div className="container-listing flex h-[42px] items-center justify-between lg:h-[58px] lg:items-start lg:gap-3 lg:pt-[12px]">
          {/* Logo: at the start (left in LTR, mirrored in RTL) on
              mobile and desktop. */}
          <NavLink
            to="/"
            className="flex shrink-0 items-center lg:self-start"
            onClick={() => setOpen(false)}
          >
            <img
              src={logoLight}
              alt={t("nav.logoAlt")}
              className="logo-light h-7 w-auto object-contain lg:h-8 xl:h-9"
            />
            <img
              src={logoDark}
              alt={t("nav.logoAlt")}
              className="logo-dark h-7 w-auto object-contain lg:h-8 xl:h-9"
            />
          </NavLink>

          {/* Mobile theme button: end side (right in LTR, mirrored
              in RTL) of the logo row, fairly small. It lives only
              here below lg, so it is removed from the Menu drawer
              to avoid duplicate display. Desktop keeps its own
              ThemeToggle in the tools row below. */}
          <div className="lg:hidden">
            <ThemeToggle className="!h-8 !w-8 [&>svg]:h-[18px] [&>svg]:w-[18px]" />
          </div>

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

          {/* Desktop tools only. Below lg the top shows the logo,
                theme button, tab row and search/filter; language
                lives in the Menu drawer. */}
          <div className="hidden shrink-0 items-center gap-0.5 sm:gap-1 lg:flex">
            <LanguageSwitcher />
            <ThemeToggle />

            <AccountLink />

            <FavoritesIconLink count={favoritesCount} />
          </div>
        </div>

        {/* Mobile search + filter row (below lg only), FIRST row
              under the logo: search at maximum width, plain modern
              filter icon button beside it (no blue background, no
              border). Search is scoped to the selected category
              tab; Filter opens the real Filter & Sort sheet. */}
        <div className="flex items-center gap-1 px-3 pb-0.5 pt-0.5 lg:hidden">
          <form
            onSubmit={handleSearchSubmit}
            className="relative min-w-0 flex-1"
            role="search"
          >
            <label htmlFor="mobile-navbar-search-input" className="sr-only">
              {t("nav.searchCars")}
            </label>
            <SearchIcon
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ash"
              aria-hidden="true"
            />
            <input
              id="mobile-navbar-search-input"
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={t(
                searchCategory
                  ? SEARCH_PLACEHOLDER_KEYS[searchCategory]
                  : "nav.searchPlaceholder",
              )}
              className="h-10 w-full rounded-full border border-card bg-card ps-9 pe-3 text-[13px] text-bone outline-none transition-[border-color,box-shadow] placeholder:text-ash/80 focus:border-brass focus:ring-2 focus:ring-brass/20"
            />
          </form>
          <button
            type="button"
            onClick={handleFilterClick}
            aria-label={t("nav.filter")}
            title={t("nav.filter")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-bone transition-colors hover:bg-graphite-100 hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            <SlidersIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {/* Mobile category tabs (below lg only), SECOND row under
              search: one row, text only, no icons, horizontally
              scrollable, active glass pill. On the Way Cars opens
              the small America/Dubai sheet. */}
        <nav
          ref={tabsRef}
          className="flex gap-1 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
          aria-label={t("nav.mobileNavigation")}
        >
          {MOBILE_TABS.map((tab) => {
            const isActive =
              tab.to === "/"
                ? location.pathname === "/"
                : isCategoryActive(location, tab.to);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                data-active={isActive}
                aria-current={isActive ? "page" : undefined}
                className={mobileTabClass(isActive)}
                onClick={() => setOnTheWayOpen(false)}
              >
                {t(tab.labelKey)}
              </Link>
            );
          })}
          <button
            type="button"
            data-active={onTheWayActive}
            aria-haspopup="true"
            aria-expanded={onTheWayOpen}
            className={mobileTabClass(onTheWayActive)}
            onClick={() => setOnTheWayOpen((value) => !value)}
          >
            {t("nav.onTheWayCars")}
            <ChevronDownIcon
              className={clsx(
                "ms-0.5 h-3 w-3 shrink-0 transition-transform duration-200",
                onTheWayOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        </nav>

        {/* On the Way sheet: small popover directly under the tab
              row, overlaying the content below the tab row at the
              end side, because it belongs to the
              tab. It is positioned against the header wrapper (not
              the scrollable tab row, which would clip it): top is
              the 42px logo row + 44px search row + 34px tab row +
              2px gap. Fairly
              small radius, clamped inside the viewport padding. */}
        <div
          className={clsx(
            "absolute end-3 top-[122px] z-50 w-48 max-w-[calc(100vw-24px)] rounded-md glass-panel-strong p-1 shadow-lg transition-all duration-200 lg:hidden",
            onTheWayOpen
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1 opacity-0",
          )}
          role="menu"
          aria-hidden={!onTheWayOpen}
        >
          {ON_THE_WAY_LINKS.map((link) => (
            <CategoryNavLink
              key={link.to}
              to={link.to}
              label={t(link.labelKey)}
              onClick={() => setOnTheWayOpen(false)}
              className={({ isActive }) =>
                clsx(
                  "flex min-h-9 items-center rounded px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                  isActive
                    ? "bg-brass/10 text-brass-dark"
                    : "text-bone hover:bg-graphite-100",
                )
              }
            />
          ))}
        </div>

      </div>
    </header>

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
          "fixed inset-y-0 end-0 z-50 flex h-dvh w-[min(78%,280px)] flex-col overflow-hidden glass-panel-strong transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden",
          open
            ? "translate-x-0 shadow-2xl"
            : "ltr:translate-x-full rtl:-translate-x-full",
        )}
        aria-label={t("nav.mobileNavigation")}
        aria-hidden={!open}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-card px-3 py-2.5">
          <NavLink
            to="/"
            className="flex shrink-0 items-center"
            onClick={() => setOpen(false)}
            tabIndex={open ? 0 : -1}
          >
            <img
              src={logoLight}
              alt={t("nav.logoAlt")}
              className="logo-light h-7 w-auto object-contain"
            />
            <img
              src={logoDark}
              alt={t("nav.logoAlt")}
              className="logo-dark h-7 w-auto object-contain"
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

        {/* Menu holds only language. Theme lives in the top logo
              row; tabs live in the top row; Home, Favorite, Sell
              and Account live
              in the bottom row; search/filter live above the tabs.
              Nothing is duplicated here. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          <div className="flex flex-col gap-1">
            <div className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ash">
              {t("nav.language")}
            </div>
            <LanguageSwitcher variant="list" />

          </div>
        </div>
      </nav>

      {/* Mobile bottom navigation (below lg only): Home, Favorite,
            Sell, Account, Menu. Desktop keeps the top navbar exactly
            as before. z-30 sits below the drawer overlay (z-40),
            drawer (z-50), auth (z-70) and filter sheet (z-90), so
            every modal covers it. */}
      <div
        className={clsx(
          "fixed inset-x-0 bottom-0 z-30 transition-transform duration-300 ease-out motion-reduce:transition-none lg:hidden",
          barsHidden && !open ? "translate-y-full" : "translate-y-0",
        )}
      >
        <nav
          className="glass-nav border-t border-card shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label={t("nav.mobileNavigation")}
        >
          <div className="grid grid-cols-5">
            <BottomNavItem
              to="/"
              label={t("nav.home")}
              icon={HomeIcon}
              isActive={location.pathname === "/"}
            />
            <BottomNavItem
              to={FAVORITES_PATH}
              label={t("nav.favorites")}
              icon={HeartIcon}
              badgeCount={favoritesCount}
              isActive={location.pathname === FAVORITES_PATH}
            />
            {/* Sell: compact centre pill with the Sell text inside
                  the button. No account -> Create Account;
                  unverified seller -> verification; verified
                  seller -> dashboard. */}
            <button
              type="button"
              onClick={handleSellClick}
              aria-label={t("nav.sell")}
              className="flex min-h-[54px] min-w-0 items-center justify-center px-0.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass"
            >
              <span className="flex h-8 max-w-full items-center justify-center gap-1 whitespace-nowrap rounded-full bg-brand px-2.5 text-[11px] font-semibold leading-none text-white shadow-[0_6px_14px_rgba(37,99,235,0.35)] transition-transform active:scale-95">
                <PlusIcon className="h-3.5 w-3.5 shrink-0 text-white" aria-hidden="true" />
                {t("nav.sell")}
              </span>
            </button>
            <BottomNavItem
              label={t("nav.account")}
              icon={UserIcon}
              isActive={
                location.pathname.startsWith("/seller/") ||
                location.pathname.startsWith("/admin/")
              }
              onClick={handleAccountClick}
            />
            <BottomNavItem
              label={t("nav.menu")}
              icon={MenuIcon}
              isActive={open}
              ariaExpanded={open}
              onClick={() => {
                setOnTheWayOpen(false);
                setOpen(true);
              }}
            />
          </div>
        </nav>
      </div>
    </>
  );
};
