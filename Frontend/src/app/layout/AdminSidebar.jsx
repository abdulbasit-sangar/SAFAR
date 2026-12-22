import { NavLink } from "react-router-dom";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../store/auth/AuthContext.jsx";
import { areaPrefixForRole } from "../../shared/utils/areaPath.js";
import {
  DashboardIcon,
  CarSilhouetteIcon,
  PlusIcon,
  UserIcon,
  UsersIcon,
  GlobeIcon,
  AwardIcon,
  BanknoteIcon,
  CommentIcon,
  SettingsIcon,
  ShieldIcon,
} from "../../shared/components/icons.jsx";

// Paths are stored WITHOUT the area prefix. The prefix is picked from the
// logged-in role: "/admin" for the main admin, "/seller" for sellers.
const LINKS = [
  {
    path: "/dashboard",
    labelKey: "admin.dashboard",
    end: true,
    icon: DashboardIcon,
  },
  {
    path: "/listings",
    labelKey: "admin.manageListings",
    end: true,
    icon: CarSilhouetteIcon,
  },
  {
    path: "/listings/usa-auction-cars",
    labelKey: "nav.usaAuctionCars",
    end: true,
    icon: GlobeIcon,
  },
  {
    path: "/listings/create",
    labelKey: "admin.createListing",
    end: true,
    icon: PlusIcon,
  },
  {
    path: "/profile",
    labelKey: "admin.profile",
    end: true,
    icon: UserIcon,
  },
];

// Visible only to superadmins.
// Actual authorization is enforced by the backend and protected routes.
const SUPERADMIN_LINKS = [
  {
    path: "/sellers",
    labelKey: "admin.sellers",
    end: true,
    icon: UsersIcon,
  },
];

// Seller sidebar (spec order). Logout lives in the layout sidebar footer.
const SELLER_LINKS = [
  { path: "/dashboard", labelKey: "sellerNav.dashboard", ns: "seller", end: true, icon: DashboardIcon },
  { path: "/listings", labelKey: "sellerNav.myListings", ns: "seller", end: true, icon: CarSilhouetteIcon },
  { path: "/listings/create", labelKey: "sellerNav.createListing", ns: "seller", end: true, icon: PlusIcon },
  { path: "/profile", labelKey: "sellerNav.myProfile", ns: "seller", end: true, icon: UserIcon },
  { path: "/verification", labelKey: "sellerNav.verification", ns: "seller", end: true, icon: ShieldIcon },
  { path: "/membership", labelKey: "sellerNav.membership", ns: "seller", end: true, icon: AwardIcon },
  { path: "/payments", labelKey: "sellerNav.payments", ns: "seller", end: true, icon: BanknoteIcon },
  { path: "/notifications", labelKey: "sellerNav.notifications", ns: "seller", end: true, icon: CommentIcon },
  { path: "/settings", labelKey: "sellerNav.accountSettings", ns: "seller", end: true, icon: SettingsIcon },
];

const linkClass = ({ isActive }) =>
  clsx(
    [
      "group relative flex h-11 w-full items-center gap-3",
      "rounded-xl px-3.5 text-sm font-medium",
      "transition-colors duration-150",
      "focus-visible:outline-none focus-visible:ring-2",
      "focus-visible:ring-brass/60 focus-visible:ring-offset-2",
    ],
    isActive
      ? [
          "admin-link-active",
          "before:absolute before:inset-y-2.5 before:left-0",
          "before:w-[3px] before:rounded-r-full before:bg-[#2563EB]",
        ]
      : [
          "text-ash",
          "hover:bg-graphite-100 hover:text-bone",
        ],
  );

export const AdminSidebar = ({ onNavigate }) => {
  const { t } = useTranslation("layout");
  const { t: tSeller } = useTranslation("seller");
  const { admin } = useAuth();

  const prefix = areaPrefixForRole(admin?.role);
  const baseLinks =
    admin?.role === "superadmin"
      ? [...LINKS, ...SUPERADMIN_LINKS]
      : SELLER_LINKS;
  const links = baseLinks.map((link) => ({
    ...link,
    to: `${prefix}${link.path}`,
  }));

  return (
    <nav
      aria-label={t("admin.navigation", {
        defaultValue: "Admin navigation",
      })}
      className="flex flex-col gap-1.5 p-3"
    >
      {links.map(({ to, labelKey, ns, end = true, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={linkClass}
          onClick={onNavigate}
        >
          <Icon
            aria-hidden="true"
            className="h-[18px] w-[18px] shrink-0 transition-colors duration-150 group-hover:text-current"
          />

          <span className="min-w-0 flex-1 truncate">
            {ns === "seller" ? tSeller(labelKey) : t(labelKey)}
          </span>
        </NavLink>
      ))}
    </nav>
  );
};
