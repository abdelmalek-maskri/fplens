import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { POSITION_COLORS } from "../lib/constants";
import { useWatchlist } from "../hooks";
import Loading from "../components/feedback/Loading";
import ErrorState from "../components/feedback/ErrorState";
import Collapse from "../components/ui/Collapse";
import SuggestedSection from "./watchlist/SuggestedSection";
import WatchedPlayerRow, { ROW_COLS, ROW_MIN_WIDTH } from "./watchlist/WatchedPlayerRow";

export default function Watchlist() {
  const navigate = useNavigate();
  const { data: watchData, isLoading, error, add, remove, watchIds } = useWatchlist();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const searchRef = useRef(null);

  // The reader just opened the panel to search. Not autoFocus: the panel stays
  // mounted after its first open, so autoFocus would fire only once.
  useEffect(() => {
    if (showAdd) searchRef.current?.focus();
  }, [showAdd]);

  const allPlayers = useMemo(() => watchData?.allPlayers ?? [], [watchData]);
  const watchedPlayers = useMemo(
    () => [...(watchData?.players ?? [])].sort((a, b) => b.predicted_points - a.predicted_points),
    [watchData]
  );

  const searchResults = useMemo(() => {
    if (!search) return [];
    const q = search.toLowerCase();
    return allPlayers
      .filter((p) => !watchIds.includes(p.element))
      .filter(
        (p) => p.web_name.toLowerCase().includes(q) || (p.team_name || "").toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [allPlayers, search, watchIds]);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState message="Failed to load watchlist." />;
  if (!watchData) return null;

  return (
    <div className="space-y-8 stagger">
      <div>
        <div className="flex items-center justify-between">
          <span className="section-label">Your watchlist</span>
          <button
            onClick={() => {
              setShowAdd(!showAdd);
              setSearch("");
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              showAdd
                ? "bg-surface-300 text-surface-800 hover:bg-surface-400"
                : "bg-brand-700 text-white hover:bg-brand-800"
            }`}
          >
            {showAdd ? "Done" : "+ Add player"}
          </button>
        </div>

        <Collapse open={showAdd} className="mt-3 max-w-md">
          <input
            type="text"
            aria-label="Search player or team"
            placeholder="Search player or team"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            ref={searchRef}
            className="input-field w-full"
          />
          {searchResults.length > 0 && (
            <div className="mt-1 border border-surface-200 rounded-md divide-y divide-surface-200/60">
              {searchResults.map((p) => (
                <button
                  key={p.element}
                  onClick={() => {
                    add(p.element);
                    setSearch("");
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-surface-200 transition-colors"
                >
                  <span className="text-base text-surface-900">
                    {p.web_name}
                    <span className="text-xs text-surface-500 ml-2">
                      {p.team_name} ·{" "}
                      <span className={POSITION_COLORS[p.position]}>{p.position}</span> · £
                      {p.value.toFixed(1)}m
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-brand-700">+ Add</span>
                </button>
              ))}
            </div>
          )}
          {search && searchResults.length === 0 && (
            <p className="text-sm text-surface-500 py-3">No players found</p>
          )}
        </Collapse>

        {watchedPlayers.length > 0 ? (
          <div className="card mt-3 max-w-5xl p-4">
            {/* The fixed columns are wider than a phone, so the table scrolls
                rather than the page. The header rides inside the same scroll
                container, or it would slide out of line with the rows. */}
            <div className="overflow-x-auto">
              <div className={ROW_MIN_WIDTH}>
                <div
                  className={`${ROW_COLS} pb-2 text-xs text-surface-500 uppercase tracking-wide`}
                >
                  <span>Player</span>
                  {/* "Predicted", "Next" and "Owned" each named a column without
                  saying what was in it. The figures are points, an opponent
                  and a percentage, which is three different things. */}
                  <span className="text-right">Pred. pts</span>
                  <span className="text-right">Form</span>
                  <span className="text-right">Opponent</span>
                  <span className="text-right">Owned %</span>
                  <span />
                </div>
                {watchedPlayers.map((p) => (
                  <WatchedPlayerRow
                    key={p.element}
                    p={p}
                    onNavigate={navigate}
                    onRemove={() => remove(p.element)}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          // The old empty state was one grey sentence pointing at a button on
          // the far side of the page that was not open yet. This puts the
          // action in the place the reader is already looking.
          <div className="card mt-3 max-w-5xl border-dashed px-6 py-10 text-center">
            <p className="text-base font-semibold text-surface-900">No players watched yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-surface-500">
              A watchlist keeps the players you are thinking about in one place, with their
              prediction, form and next opponent side by side.
            </p>
            {!showAdd && (
              <button
                onClick={() => setShowAdd(true)}
                className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
              >
                Search for a player
              </button>
            )}
            <p className="note mt-3">or pick one from the lists below</p>
          </div>
        )}
      </div>

      <SuggestedSection allPlayers={allPlayers} watchedIds={watchIds} onAdd={add} />
    </div>
  );
}
