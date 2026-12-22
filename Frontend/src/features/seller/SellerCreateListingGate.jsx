import { lazy, Suspense } from "react";
import { useAuth } from "../../store/auth/AuthContext.jsx";
import { RouteLoadingFallback } from "../../app/router/RouteLoadingFallback.jsx";
import VerificationPage from "./VerificationPage.jsx";

const CreateListingPage = lazy(
  () => import("../admin/create-listing/CreateListingPage.jsx"),
);

// Unverified sellers clicking Create Listing get the verification flow
// with the required message; verified sellers get the real form. The
// backend enforces the same rule (SELLER_NOT_VERIFIED) — this is UX.
export default function SellerCreateListingGate() {
  const { admin } = useAuth();
  if (admin?.verificationStatus !== "verified") {
    return <VerificationPage requiredMessage />;
  }
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <CreateListingPage />
    </Suspense>
  );
}
