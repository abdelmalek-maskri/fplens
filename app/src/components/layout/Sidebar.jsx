import { NavLink } from "react-router-dom";
import { forwardRef } from "react";
import { gameweekPhase, snapshotFreshness } from "../../lib/freshness";

const navItems = [
  {
    section: "PREDICTIONS",
    items: [
      { name: "Dashboard", path: "/" },
      { name: "Optimal XI", path: "/optimal-xi" },
      { name: "Accuracy", path: "/accuracy" },
    ],
  },
  {
    section: "PLANNING",
    items: [
      { name: "My Team", path: "/my-team" },
      { name: "Transfers", path: "/transfers" },
      { name: "Fixture Ticker", path: "/fixtures" },
    ],
  },
  {
    section: "SCOUTING",
    items: [
      { name: "Player Compare", path: "/compare" },
      { name: "News & Sentiment", path: "/news" },
      { name: "Watchlist", path: "/watchlist" },
    ],
  },
  {
    section: "ANALYSIS",
    items: [{ name: "Model Insights", path: "/insights" }],
  },
];

function formatDeadline(deadlineAt) {
  if (!deadlineAt) return null;
  return (
    deadlineAt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) +
    " · " +
    deadlineAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

const Sidebar = forwardRef(function Sidebar({ open, onClose, gwData }, ref) {
  const phase = gameweekPhase(gwData?.predicted_gw, gwData?.deadline);
  const currentGw = phase.gw;
  const deadline = formatDeadline(phase.deadlineAt);
  const freshness = snapshotFreshness(gwData?.generated_at);
  return (
    <aside
      ref={ref}
      aria-label="Site navigation"
      role={open ? "dialog" : undefined}
      aria-modal={open ? true : undefined}
      className={`fixed left-0 top-0 h-screen w-[200px] bg-surface-100 border-r border-surface-300 flex flex-col z-50 transition-transform duration-150 ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
    >
      <div className="px-3 py-3 border-b border-surface-300">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-brand-700 flex items-center justify-center">
              <span className="text-white font-bold text-2xs leading-none">FL</span>
            </div>
            <div>
              {/* The site's name, not the page's. It was an h1, which left every
                  page with two of them once the content gained a real
                  heading, and the one naming the page is the one that
                  should win. */}
              <span className="block font-semibold text-surface-900 text-sm leading-none">
                FPLens
              </span>
              <p className="text-2xs text-surface-500 mt-0.5">
                {currentGw ? `Gameweek ${currentGw}` : "—"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="lg:hidden text-surface-600 hover:text-surface-800"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {navItems.map((group, idx) => (
          <div
            key={group.section}
            className={idx > 0 ? "mt-1 pt-1 border-t border-surface-300" : ""}
          >
            <p className="text-2xs font-medium text-surface-400 tracking-widest px-2.5 mb-1 mt-2">
              {group.section}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    onClick={onClose}
                    className={({ isActive }) => (isActive ? "nav-item-active" : "nav-item")}
                  >
                    <span>{item.name}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-3 pb-2.5 pt-2 border-t border-surface-300">
        <div className="flex items-center gap-1.5 px-0.5" title={freshness.detail ?? undefined}>
          <span className={`status-${freshness.level}`} />
          <span className="text-2xs text-surface-600">{freshness.label}</span>
          {deadline && (
            <span className="text-2xs text-surface-500 ml-auto">
              {phase.locked ? "Kicked off" : "Deadline"}
            </span>
          )}
        </div>
        {deadline && (
          <p className="text-2xs text-surface-400 mt-0.5 px-0.5 text-right">{deadline}</p>
        )}
      </div>
    </aside>
  );
});

export default Sidebar;
