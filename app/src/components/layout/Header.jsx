import { useLocation } from "react-router-dom";
import { useState, useCallback, useEffect } from "react";
import { refresh } from "../../lib/api";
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
  const [syncedAt, setSyncedAt] = useState(null);
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    document.title = pageTitle(pathname);
  }, [pathname]);

  const phase = gameweekPhase(gwData?.predicted_gw, gwData?.deadline);
  const lastUpdated = syncedAt ?? snapshotFreshness(gwData?.generated_at).detail;
  // The bar names the gameweek on every route, not the page. The page's own
  // name is an h1 in the content now, and printing it twice within 60px of
  // itself was the obvious cost of adding one. The deadline is worth carrying
  // everywhere: it governs transfers, which matters on more than one page.
  const headingTitle = phase.gw
    ? `Gameweek ${phase.gw}${phase.locked ? " · in play" : ""}`
    : SITE_NAME;
  const deadlineLabel = formatDeadlineShort(phase);

  const handleRefresh = useCallback(() => {
    setSpinning(true);
    refresh()
      .then(() => {
        setSyncedAt(
          "Synced " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        );
      })
      .catch(() => {
        setSyncedAt("Sync failed");
      })
      .finally(() => setSpinning(false));
  }, []);

  return (
    <header className="fixed top-0 left-0 lg:left-[200px] right-0 h-11 bg-surface-100/95 backdrop-blur-sm border-b border-surface-300 z-30">
      {/* The bar spans the viewport but its contents sit on the same capped,
          centred column as the page, or the gameweek and the Sync button would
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
          <button
            onClick={handleRefresh}
            aria-label="Sync data"
            className="flex items-center gap-1 text-2xs font-medium text-surface-500 hover:text-brand-700 px-2 py-1 rounded hover:bg-surface-200/50 transition-colors"
          >
            <svg
              className={`w-3 h-3 transition-transform duration-500 ${spinning ? "animate-spin" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span className="hidden sm:inline">Sync</span>
          </button>
        </div>
      </div>
    </header>
  );
}
