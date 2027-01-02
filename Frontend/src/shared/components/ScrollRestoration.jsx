import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Scroll management for the public site.
 *
 * Forward navigation (clicking a tab, a car card, a link) starts the
 * new page at the top. Back/forward navigation restores the exact
 * scroll position the user left, so returning from a vehicle detail
 * page lands back on the same listing card, with the tab, search,
 * filters and sort already preserved by the URL.
 *
 * Positions are kept per history entry (location.key) in memory for
 * the session. Restoration retries briefly because listing pages
 * load their cards asynchronously and the document is shorter than
 * the saved position until they arrive.
 */
export const ScrollRestoration = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positionsRef = useRef(new Map());
  const currentKeyRef = useRef(location.key);

  // Continuously remember where the current page is scrolled to.
  useEffect(() => {
    let rafId = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        positionsRef.current.set(currentKeyRef.current, window.scrollY);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    currentKeyRef.current = location.key;

    if (navigationType !== "POP") {
      window.scrollTo({ top: 0 });
      return undefined;
    }

    const saved = positionsRef.current.get(location.key);
    if (!saved) {
      window.scrollTo({ top: 0 });
      return undefined;
    }

    let cancelled = false;
    const timers = [];
    const restore = () => {
      if (cancelled) return;
      window.scrollTo({ top: saved });
    };
    restore();
    // Retry while async listing content is still growing the page.
    [80, 200, 450, 900].forEach((delay) => {
      timers.push(
        window.setTimeout(() => {
          if (
            document.documentElement.scrollHeight >=
            saved + window.innerHeight
          ) {
            restore();
          }
        }, delay),
      );
    });
    return () => {
      cancelled = true;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [location.key, navigationType]);

  return null;
};
