import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar.jsx";
import { Footer } from "./Footer.jsx";
import { SkipToContent } from "../../shared/components/SkipToContent.jsx";
import { OfflineBanner } from "../../shared/components/OfflineBanner.jsx";

export const PublicLayout = () => (
  <div className="min-h-screen flex flex-col">
    <SkipToContent />
    <OfflineBanner />
    <Navbar />
    <main id="main-content" className="flex-1">
      <Outlet />
    </main>
    <Footer />
    {/* Clearance for the mobile bottom navigation bar (below lg only),
          so the footer is never hidden behind it. */}
    <div
      aria-hidden="true"
      className="bg-white lg:hidden"
      style={{ height: "calc(54px + env(safe-area-inset-bottom))" }}
    />
  </div>
);
