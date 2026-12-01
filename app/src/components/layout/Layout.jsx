import { useState, useEffect, useRef, useCallback } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { useLocation } from "react-router-dom";
import { useGameweek } from "../../hooks/useGameweek";
import { prefetchNews } from "../../lib/api";
import { ROUTE_META } from "../../lib/routeMeta";

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { data: gwData } = useGameweek();
  const sidebarRef = useRef(null);
  const menuButtonRef = useRef(null);
  const wasOpenRef = useRef(false);

  // The news fetch is the one request on the site that can take two minutes,
  // and it used to start only when someone opened that page. Starting it here
  // means the wait is spent on whatever page they are already reading.
  //
  // On idle rather than immediately: the first paint and the snapshot files
  // the current page needs come first, and this answers nothing the reader is
  // looking at yet.
  useEffect(() => {
    // Called through a wrapper rather than stored bare: these are methods on
    // window, and some browsers throw on an unbound call. Safari has no
    // requestIdleCallback at all, hence the timeout fallback.
    const idle = window.requestIdleCallback
      ? (fn) => window.requestIdleCallback(fn, { timeout: 5000 })
      : (fn) => setTimeout(fn, 2000);
    const cancel = window.cancelIdleCallback
      ? (h) => window.cancelIdleCallback(h)
      : (h) => clearTimeout(h);

    const handle = idle(() => prefetchNews());
    return () => cancel(handle);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [sidebarOpen]);

  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  // Without this a reader who closes the drawer is dropped at the top of the
  // document, with no way back to the control they were just using.
  //
  // Focus goes to the menu button by name rather than to whatever was active
  // when the drawer opened: Safari does not focus a button when it is clicked,
  // so document.activeElement is often <body> there. The menu button is the
  // only thing that opens this, so it is always the right place to come back to.
  useEffect(() => {
    if (sidebarOpen) {
      wasOpenRef.current = true;
      sidebarRef.current?.querySelector("a[href], button:not([disabled])")?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [sidebarOpen]);

  // Crossing into the desktop layout hides the backdrop and the close button,
  // both lg:hidden, but would leave aria-modal and the focus trap switched on
  // over a sidebar that is now simply part of the page. That walls a screen
  // reader off from content it can see.
  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 1024px)");
    if (!mq) return;
    const sync = (e) => {
      if (e.matches) setSidebarOpen(false);
    };
    sync(mq);
    // addListener is the pre-14 Safari spelling, which is the browser this
    // whole effect exists for.
    mq.addEventListener ? mq.addEventListener("change", sync) : mq.addListener(sync);
    return () =>
      mq.removeEventListener ? mq.removeEventListener("change", sync) : mq.removeListener(sync);
  }, []);

  const handleTrapFocus = useCallback((e) => {
    if (e.key !== "Tab" || !sidebarRef.current) return;
    const focusable = sidebarRef.current.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    document.addEventListener("keydown", handleTrapFocus);
    return () => document.removeEventListener("keydown", handleTrapFocus);
  }, [sidebarOpen, handleTrapFocus]);

  return (
    <div className="min-h-screen bg-surface-100 text-surface-800">
      {sidebarOpen && (
        // A click-catcher, not a control. Escape and the drawer's own close
        // button already cover keyboard and screen reader, so announcing this
        // only duplicates their name and puts a viewport-sized button in the
        // tab order. tabIndex is required alongside aria-hidden, which may not
        // sit on anything focusable.
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar
        ref={sidebarRef}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        gwData={gwData}
      />
      <Header
        onMenuToggle={() => setSidebarOpen((o) => !o)}
        gwData={gwData}
        menuButtonRef={menuButtonRef}
      />

      {/* Capped and centred. Nothing used to limit this, so on a wide monitor
          the content filled 2349px of a 2560px viewport: the player table's
          eight columns spread edge to edge with hundreds of pixels of nothing
          between them, which reads as stretched rather than composed, and
          makes text that is fine on a laptop look tiny. */}
      <main className="lg:ml-[200px] pt-11 min-h-screen">
        <div className="mx-auto max-w-[1600px] p-4 sm:p-5 lg:px-8">
          {/* Rendered here rather than in each page, from the same ROUTE_META
              the tab title and the per-route HTML already read, so the three
              cannot drift apart.

              The site had no heading at all: measured on the dashboard,
              nothing in the body was larger than 16px, so no element could
              announce itself and a player's name carried the same weight as a
              column label. Routes with no entry, a player's page and the 404,
              get none: both already open with a name of their own. */}
          {ROUTE_META[pathname] && (
            <h1 className="mb-5 text-2xl font-bold tracking-tight text-surface-900">
              {ROUTE_META[pathname].name}
            </h1>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
