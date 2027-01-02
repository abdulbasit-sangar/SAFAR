import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { PublicLayout } from "../layout/PublicLayout.jsx";
import { ScrollRestoration } from "../../shared/components/ScrollRestoration.jsx";
import { AuthLayout } from "../layout/AuthLayout.jsx";
import { AdminLayout } from "../layout/AdminLayout.jsx";
import { GuestOnlyRoute } from "./GuestOnlyRoute.jsx";
import { SuperAdminOnlyRoute } from "./SuperAdminOnlyRoute.jsx";
import { RoleRoute } from "./RoleRoute.jsx";
import { RouteLoadingFallback } from "./RouteLoadingFallback.jsx";
import { AuthModalProvider } from "../../features/auth/shared/AuthModalContext.jsx";
import NotFoundPage from "./NotFoundPage.jsx";
import {
  LOCATION_DUBAI,
  LOCATION_AFGHANISTAN,
  LOCATION_ON_THE_WAY,
  LOCATION_USA_AUCTION,
} from "../../shared/constants/locations.js";

import HomePage from "../../features/catalog/home/HomePage.jsx";
import FilterResultsPage from "../../features/catalog/filters/FilterResultsPage.jsx";

const SearchResultsPage = lazy(
  () => import("../../features/catalog/search/SearchResultsPage.jsx"),
);
const CarDetailsPage = lazy(
  () => import("../../features/catalog/details/CarDetailsPage.jsx"),
);
const FavoritesPage = lazy(
  () => import("../../features/catalog/favorites/FavoritesPage.jsx"),
);

const AdminLoginPage = lazy(
  () => import("../../features/auth/login/AdminLoginPage.jsx"),
);
const RegisterPage = lazy(
  () => import("../../features/auth/register/RegisterPage.jsx"),
);
const ForgotPasswordPage = lazy(
  () => import("../../features/auth/forgot-password/ForgotPasswordPage.jsx"),
);
const GoogleCompletePage = lazy(
  () => import("../../features/auth/google-complete/GoogleCompletePage.jsx"),
);
const ProfilePage = lazy(
  () => import("../../features/auth/profile/ProfilePage.jsx"),
);

const DashboardPage = lazy(
  () => import("../../features/admin/dashboard/DashboardPage.jsx"),
);
const CreateListingPage = lazy(
  () => import("../../features/admin/create-listing/CreateListingPage.jsx"),
);
const EditListingPage = lazy(
  () => import("../../features/admin/edit-listing/EditListingPage.jsx"),
);
const ManageListingsPage = lazy(
  () => import("../../features/admin/manage-listings/ManageListingsPage.jsx"),
);
const SellersPage = lazy(
  () => import("../../features/admin/sellers/SellersPage.jsx"),
);
const VerificationPage = lazy(
  () => import("../../features/seller/VerificationPage.jsx"),
);
const SellerCreateListingGate = lazy(
  () => import("../../features/seller/SellerCreateListingGate.jsx"),
);
const SellerProfilePage = lazy(() =>
  import("../../features/seller/SellerPages.jsx").then((m) => ({
    default: m.SellerProfilePage,
  })),
);
const SellerMembershipPage = lazy(() =>
  import("../../features/seller/SellerPages.jsx").then((m) => ({
    default: m.SellerMembershipPage,
  })),
);
const SellerPaymentsPage = lazy(() =>
  import("../../features/seller/SellerPages.jsx").then((m) => ({
    default: m.SellerPaymentsPage,
  })),
);
const SellerNotificationsPage = lazy(() =>
  import("../../features/seller/SellerPages.jsx").then((m) => ({
    default: m.SellerNotificationsPage,
  })),
);
const SellerSettingsPage = lazy(() =>
  import("../../features/seller/SellerPages.jsx").then((m) => ({
    default: m.SellerSettingsPage,
  })),
);

const AuctionListPage = lazy(
  () => import("../../features/auctions/pages/AuctionListPage.jsx"),
);
const AuctionDetailPage = lazy(
  () => import("../../features/auctions/pages/AuctionDetailPage.jsx"),
);
const withSuspense = (Element) => (
  <Suspense fallback={<RouteLoadingFallback />}>{Element}</Suspense>
);

const RedirectToListings = () => {
  const location = useLocation();
  return <Navigate to={`/listings${location.search}`} replace />;
};

// Old seller auth URLs (bookmarks, shared links, backend Google-error
// redirects): the duplicate full pages are gone, so land on the home
// page and let AuthModalProvider auto-open the centered window on the
// right tab. A whitelisted Google error code is carried through so
// the window shows the localized message. Router state is preserved
// so a guard's intended page survives as the post-sign-in return.
const GOOGLE_ERROR_CODES = new Set([
  "google_failed",
  "google_admin_email",
  "google_not_configured",
]);
const AuthEntryRedirect = ({ mode }) => {
  const location = useLocation();
  const error = new URLSearchParams(location.search).get("error");
  const params = new URLSearchParams({ auth: mode });
  if (GOOGLE_ERROR_CODES.has(error)) params.set("error", error);
  return (
    <Navigate to={`/?${params.toString()}`} state={location.state} replace />
  );
};

// Protected areas under DIFFERENT URL prefixes, guarded by RoleRoute:
//   /admin/*  -> superadmin only, login at /admin/login
//   /seller/* -> seller only,     sign-in via the centered modal window
// Sellers never get the /admin/sellers page. The backend still
// enforces this with requireRole("superadmin")   RoleRoute is UX only.
// Legacy /manager/* URLs redirect to their /seller/* equivalents.
// NOTE: the routes are written out twice on purpose, as direct <Route>
// children. React Router does not reliably flatten a <Route> list passed
// through a fragment variable, so sharing them via a variable risks the
// nested routes not matching.

export const AppRouter = () => (
  <BrowserRouter>
    <ScrollRestoration />
    <AuthModalProvider>
      <Routes>
        {/* ── Public site ─────────────────────────────────────────────── */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/listings" element={<FilterResultsPage />} />
          <Route
            path="/imported-cars"
            element={
              <FilterResultsPage
                fixedProvince={LOCATION_AFGHANISTAN}
                fixedTitle="Imported Cars"
              />
            }
          />
          <Route
            path="/dubai-cars"
            element={
              <FilterResultsPage
                fixedProvince={LOCATION_DUBAI}
                fixedTitle="Dubai Cars"
              />
            }
          />
          <Route
            path="/usa-auction-cars"
            element={
              <FilterResultsPage
                fixedProvince={LOCATION_USA_AUCTION}
                fixedTitle="USA Auction Cars"
                defaultSort="sale_time"
              />
            }
          />
          <Route
            path="/on-the-way/from-america-to-herat"
            element={
              <FilterResultsPage
                fixedProvince={LOCATION_ON_THE_WAY.AMERICA_TO_HERAT}
                fixedTitle="From America to Herat"
              />
            }
          />
          <Route
            path="/on-the-way/from-dubai-to-herat"
            element={
              <FilterResultsPage
                fixedProvince={LOCATION_ON_THE_WAY.DUBAI_TO_HERAT}
                fixedTitle="From Dubai to Herat"
              />
            }
          />
          <Route path="/search" element={withSuspense(<SearchResultsPage />)} />
          <Route path="/filter" element={<RedirectToListings />} />
          <Route path="/cars/:id" element={withSuspense(<CarDetailsPage />)} />
          <Route path="/favorites" element={withSuspense(<FavoritesPage />)} />
          <Route
            path="/usa-auction-cars"
            element={withSuspense(<AuctionListPage />)}
          />
          <Route
            path="/usa-auction-cars/:slugOrId"
            element={withSuspense(<AuctionDetailPage />)}
          />
        </Route>

        {/* ── Auth screens   footer, no navbar ────────────────────────── */}
        <Route element={<AuthLayout />}>
          {/* ── Separate logins ─────────────────────────────────────── */}
          {/* Main admin only */}
          <Route
            path="/admin/login"
            element={
              <GuestOnlyRoute>
                {withSuspense(<AdminLoginPage />)}
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/admin/register"
            element={
              <GuestOnlyRoute>{withSuspense(<RegisterPage />)}</GuestOnlyRoute>
            }
          />
          <Route
            path="/admin/forgot-password"
            element={
              <GuestOnlyRoute>
                {withSuspense(<ForgotPasswordPage />)}
              </GuestOnlyRoute>
            }
          />
          {/* Seller sign-in/up is the centered modal window only; the
            old full-page URLs redirect home and open it. */}
          <Route
            path="/seller/login"
            element={<AuthEntryRedirect mode="signin" />}
          />
          <Route
            path="/seller/register"
            element={<AuthEntryRedirect mode="signup" />}
          />
          <Route
            path="/seller/google/complete"
            element={withSuspense(<GoogleCompletePage />)}
          />
          <Route
            path="/seller/forgot-password"
            element={
              <GuestOnlyRoute>
                {withSuspense(<ForgotPasswordPage isSeller />)}
              </GuestOnlyRoute>
            }
          />
          {/* Legacy manager URLs   redirect, do not break bookmarks */}
          <Route
            path="/manager/login"
            element={<AuthEntryRedirect mode="signin" />}
          />
          <Route
            path="/manager/register"
            element={<AuthEntryRedirect mode="signup" />}
          />
          <Route
            path="/manager/pending"
            element={<AuthEntryRedirect mode="signin" />}
          />
          <Route
            path="/manager/forgot-password"
            element={<Navigate to="/seller/forgot-password" replace />}
          />
          <Route
            path="/admin/register-manager"
            element={<AuthEntryRedirect mode="signup" />}
          />
        </Route>

        {/* ── Protected: main admin area ──────────────────────────────── */}
        <Route
          path="/admin"
          element={
            <RoleRoute allowedRoles={["superadmin"]} loginPath="/admin/login">
              <AdminLayout />
            </RoleRoute>
          }
        >
          <Route path="dashboard" element={withSuspense(<DashboardPage />)} />
          <Route
            path="listings"
            element={withSuspense(<ManageListingsPage />)}
          />
          <Route
            path="listings/usa-auction-cars"
            element={withSuspense(
              <ManageListingsPage
                fixedProvince={LOCATION_USA_AUCTION}
                fixedTitle="USA Auction Cars"
              />,
            )}
          />
          <Route
            path="listings/create"
            element={withSuspense(<CreateListingPage />)}
          />
          <Route
            path="listings/:id/edit"
            element={withSuspense(<EditListingPage />)}
          />
          <Route path="profile" element={withSuspense(<ProfilePage />)} />
          <Route
            path="sellers"
            element={
              <SuperAdminOnlyRoute>
                {withSuspense(<SellersPage />)}
              </SuperAdminOnlyRoute>
            }
          />
          <Route
            path="managers"
            element={<Navigate to="/admin/sellers" replace />}
          />
        </Route>

        {/* ── Protected: seller area ─────────────────────────────────── */}
        <Route
          path="/seller"
          element={
            <RoleRoute allowedRoles={["seller"]} loginPath="/?auth=signin">
              <AdminLayout />
            </RoleRoute>
          }
        >
          <Route index element={<Navigate to="/seller/dashboard" replace />} />
          <Route path="dashboard" element={withSuspense(<DashboardPage />)} />
          <Route
            path="listings"
            element={withSuspense(<ManageListingsPage />)}
          />
          <Route
            path="listings/usa-auction-cars"
            element={withSuspense(
              <ManageListingsPage
                fixedProvince={LOCATION_USA_AUCTION}
                fixedTitle="USA Auction Cars"
              />,
            )}
          />
          <Route
            path="listings/create"
            element={withSuspense(<SellerCreateListingGate />)}
          />
          <Route
            path="listings/:id/edit"
            element={withSuspense(<EditListingPage />)}
          />
          <Route path="profile" element={withSuspense(<SellerProfilePage />)} />
          <Route
            path="verification"
            element={withSuspense(<VerificationPage />)}
          />
          <Route
            path="membership"
            element={withSuspense(<SellerMembershipPage />)}
          />
          <Route
            path="payments"
            element={withSuspense(<SellerPaymentsPage />)}
          />
          <Route
            path="notifications"
            element={withSuspense(<SellerNotificationsPage />)}
          />
          <Route
            path="settings"
            element={withSuspense(<SellerSettingsPage />)}
          />
        </Route>

        {/* Legacy manager area   redirect every old URL to /seller/* */}
        <Route
          path="/manager/*"
          element={<Navigate to="/seller/dashboard" replace />}
        />
        <Route
          path="/manager"
          element={<Navigate to="/seller/dashboard" replace />}
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AuthModalProvider>
  </BrowserRouter>
);
