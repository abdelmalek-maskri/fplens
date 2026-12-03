import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { gameweekPhase, snapshotFreshness } from "../../lib/freshness";
import { SITE_NAME, pageTitle } from "../../lib/routeMeta";

// The weekday alone is ambiguous once a gameweek spans more than seven days,
// which blank and double gameweeks regularly do.
function formatDeadlineShort({ locked, deadlineAt }) {
  if (!deadlineAt) return null;
  // Printing a date that has gone by, in the same words as one still ahead,
  // reads as a deadline the visitor can still make.
  if (locked) return "Deadline passed";
  return (
    "Deadline " +
    deadlineAt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) +
    " · " +
    deadlineAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

export default function Header({ onMenuToggle, gwData, menuButtonRef }) {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = pageTitle(pathname);
  }, [pathname]);

  const phase = gameweekPhase(gwData?.predicted_gw, gwData?.deadline);
  const lastUpdated = snapshotFreshness(gwData?.generated_at).detail;
  // The bar names the gameweek on every route, not the page. The page's own
  // name is an h1 in the content now, and printing it twice within 60px of
  // itself was the obvious cost of adding one. The deadline is worth carrying
  // everywhere: it governs transfers, which matters on more than one page.
  const headingTitle = phase.gw
    ? `Gameweek ${phase.gw}${phase.locked ? " · in play" : ""}`
    : SITE_NAME;
  const deadlineLabel = formatDeadlineShort(phase);

  return (
    <header className="fixed top-0 left-0 lg:left-[200px] right-0 h-11 bg-surface-100/95 backdrop-blur-sm border-b border-surface-300 z-30">
      {/* The bar spans the viewport but its contents sit on the same capped,
          centred column as the page, or the gameweek and the update time would
          float away from the content they belong to on a wide monitor. */}
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between px-4 lg:px-8">
        <div className="flex items-center gap-2.5">
          <button
            ref={menuButtonRef}
            onClick={onMenuToggle}
            aria-label="Toggle menu"
            className="lg:hidden text-surface-600 hover:text-surface-800 -ml-1 mr-0.5"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
              />
            </svg>
          </button>
          <h2 className="text-sm font-semibold text-surface-900 leading-none">{headingTitle}</h2>
          {deadlineLabel && (
            <span className="text-2xs text-surface-400 hidden sm:inline">{deadlineLabel}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {lastUpdated && (
            <span className="text-2xs text-surface-400 hidden sm:inline">{lastUpdated}</span>
          )}
        </div>
      </div>
    </header>
  );
}
