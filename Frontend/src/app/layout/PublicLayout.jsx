import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "./Navbar.jsx";
import { Footer } from "./Footer.jsx";
import { SkipToContent } from "../../shared/components/SkipToContent.jsx";
import { OfflineBanner } from "../../shared/components/OfflineBanner.jsx";

export const PublicLayout = () => {
  const { pathname } = useLocation();
  const isDetailPage = /^\/cars\/[^/]+$/.test(pathname);

  return (
    <div className="min-h-screen flex flex-col">
      <SkipToContent />
      <OfflineBanner />
      <Navbar />
      {/* The navbar is fixed on every size so smart-hide can slide it
          away without shifting content; this spacer reserves its
          mobile height (42px logo + 44px search + 34px tabs = 120px,
          or the 48px detail back bar). Desktop pages already carry
          their own top padding for the fixed navbar. */}
      <div
        aria-hidden="true"
        className={isDetailPage ? "h-12 lg:hidden" : "h-[120px] lg:hidden"}
      />
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {/* Clearance for the mobile bottom navigation bar (below lg only),
            so the footer is never hidden behind it. Detail pages have
            no bottom bar, so they need no clearance. */}
      {!isDetailPage && (
        <div
          aria-hidden="true"
          className="bg-white lg:hidden"
          style={{ height: "calc(54px + env(safe-area-inset-bottom))" }}
        />
      )}
    </div>
  );
};
