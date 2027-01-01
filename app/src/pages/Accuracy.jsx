import { useEffect, useState, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { POSITION_COLORS } from "../lib/constants";
import { useAccuracy, useGameweek, usePagination, usePlayerPool } from "../hooks";
import { seasonContext } from "./accuracy/seasonContext";
import { playedOn } from "./accuracy/playedOn";
import SeasonStrip from "./accuracy/SeasonStrip";
import ModelWinner from "./accuracy/ModelWinner";
import { rankModels } from "./accuracy/rankModels";
import { gameweekPhase } from "../lib/freshness";
import XiPitch from "./accuracy/XiPitch";
import { bestXi } from "./accuracy/bestXi";
import Loading from "../components/feedback/Loading";
import SearchInput from "../components/ui/SearchInput";
import SeasonHistory from "./accuracy/SeasonHistory";
import ErrorState from "../components/feedback/ErrorState";
import EmptyState from "../components/feedback/EmptyState";
import Pagination from "../components/ui/Pagination";
import Collapse from "../components/ui/Collapse";

const POSITIONS = ["ALL", "GK", "DEF", "MID", "FWD"];
const PAGE_SIZE = 50;

function diffClass(d) {
  if (d >= 3) return "text-success-400";
  if (d <= -3) return "text-danger-400";
  return "text-surface-500";
}

function XiTotal({ value, label, hero = false }) {
  return (
    <div>
      <div
        className={`font-data tabular-nums font-bold leading-none ${
          hero ? "text-5xl text-surface-900" : "text-3xl text-surface-700"
        }`}
      >
        {value}
      </div>
      <div className="section-label mt-2">{label}</div>
    </div>
  );
}

/**
 * Where this eleven landed between the average manager and the best in the world.
 *
 * The three totals above answer "what were the numbers". This answers "was that
 * good", which is the question a reader actually has and the one three digits
 * in a row make them work out for themselves.
 */
function XiTrack({ points, average, highest }) {
  // Without a top of the scale there is nothing to be a fraction of. The track
  // is the only part of this block that needs it, so it goes rather than the
  // numbers above.
  if (!highest || highest <= 0) return null;
  const at = (n) => `${Math.min(Math.max((n / highest) * 100, 0), 100)}%`;

  return (
    <div className="mt-8 mx-auto max-w-2xl">
      {/* The eleven's own total rides the track rather than only sitting in the
          row above, so the graph carries the headline figure and is the thing
          the eye lands on. pt-7 is the room that label needs. */}
      <div className="relative pt-7">
        <span
          className="absolute top-0 -translate-x-1/2 font-data tabular-nums text-sm font-bold text-brand-700 whitespace-nowrap"
          style={{ left: at(points) }}
        >
          {points}
        </span>

        <div className="relative h-3.5 rounded-full bg-surface-300/70">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-brand-600"
            style={{ width: at(points) }}
          />
          {/* A knob at the fill's edge, so the eleven reads as a position on
              the scale rather than as however far a bar happens to reach. */}
          <span
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-brand-700 ring-2 ring-surface-100"
            style={{ left: at(points) }}
          />
          {average != null && (
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[3px] h-6 rounded-full bg-surface-700"
              style={{ left: at(average) }}
            />
          )}
        </div>
      </div>

      {/* Each label is pinned under what it describes. Laid out by the flex,
          the average would sit mid-track whatever its value was, which is
          worse than no label because it would claim a position.

          One word each, not "best in the world": the row above already names
          these, so repeating it in full would read as two of everything. */}
      <div className="relative h-7 mt-2.5">
        <span className="absolute left-0 whitespace-nowrap">
          <span className="font-data tabular-nums text-base font-bold text-surface-800">0</span>
          <span className="text-xs text-surface-600 ml-1.5">none</span>
        </span>
        {average != null && (
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: at(average) }}
          >
            <span className="font-data tabular-nums text-base font-bold text-surface-800">
              {average}
            </span>
            <span className="text-xs text-surface-600 ml-1.5">average</span>
          </span>
        )}
        <span className="absolute right-0 whitespace-nowrap">
          <span className="font-data tabular-nums text-base font-bold text-surface-800">
            {highest}
          </span>
          <span className="text-xs text-surface-600 ml-1.5">best</span>
        </span>
      </div>
    </div>
  );
}

// These two buttons are the whole comparison, so they are sized like the
// choice they are rather than like a table filter. The open one fills solid:
// at a glance you can see which pitch below belongs to which button, which
// matters most when both are open and sitting side by side.
function PitchToggle({ open, onClick, controls, points, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      className={`group inline-flex items-center gap-3 rounded-lg border-2 px-5 py-3 text-left transition-all ${
        open
          ? "border-brand-600 bg-brand-600 text-white shadow-lg shadow-brand-600/20"
          : "border-surface-300 bg-white text-surface-600 hover:border-brand-600/60 hover:text-surface-900 hover:shadow-md"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-lg transition-colors ${
          open ? "bg-white/20" : "bg-surface-200 group-hover:bg-brand-600/10"
        }`}
      >
        {open ? "\u25bc" : "\u25b6"}
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-bold">{children}</span>
        {points != null && (
          <span className={`font-data text-xs ${open ? "text-white/80" : "text-surface-500"}`}>
            {points} pts
          </span>
        )}
      </span>
    </button>
  );
}

export default function Accuracy() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useAccuracy();
  const { data: gwData } = useGameweek();
  // Only for the kits. The accuracy log gained a club per player recently, so
  // a snapshot written before that has none and every shirt renders in the
  // neutral grey. The predictions file always carries team_name, and it is
  // memoised, so this is a lookup rather than a fetch most of the time.
  const { data: poolData } = usePlayerPool();
  const [modelId, setModelId] = useState(null);
  const [positionFilter, setPositionFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  // Collapsed by default. The pitch is 520px tall and pushes the per-player
  // table off the screen, and the table is what most visitors came for.
  const [showPitch, setShowPitch] = useState(false);
  const [showBest, setShowBest] = useState(false);
  const [showSeason, setShowSeason] = useState(false);
  const tableHeadingRef = useRef(null);
  // A click in the ranking opens that model's eleven beside the best one and
  // brings them into view. Counted rather than a flag, so clicking the same
  // row twice scrolls back down the second time too.
  const teamsRef = useRef(null);
  const [revealTeams, setRevealTeams] = useState(0);
  useEffect(() => {
    if (!revealTeams) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    teamsRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    teamsRef.current?.focus({ preventScroll: true });
  }, [revealTeams]);
  const showTeamsOf = (id) => {
    setModelId(id);
    setShowPitch(true);
    setShowBest(true);
    setRevealTeams((n) => n + 1);
  };

  const modelIds = useMemo(() => Object.keys(data?.models ?? {}), [data]);
  // Open on the gameweek's winner, the model a visitor most wants to see. A
  // gameweek with one logged eleven has no winner, so it falls back to
  // config_d, the production model, when that was scored.
  const topModel = useMemo(() => rankModels(data?.models)[0]?.id, [data]);
  const selected =
    modelId ?? topModel ?? (modelIds.includes("config_d") ? "config_d" : modelIds[0]);
  const model = data?.models?.[selected];

  const players = useMemo(() => {
    const all = model?.players ?? [];
    const query = searchQuery.trim().toLowerCase();
    return all.filter(
      (p) =>
        (positionFilter === "ALL" || p.position === positionFilter) &&
        (!query || p.name.toLowerCase().includes(query))
    );
  }, [model, positionFilter, searchQuery]);

  // The unfiltered table, not the paged or position-filtered view: the best
  // possible eleven is a fact about the gameweek, not about what is on screen.
  const best = useMemo(() => bestXi(model?.players), [model]);

  const teamById = useMemo(
    () => Object.fromEntries((poolData?.players ?? []).map((p) => [p.id, p.team])),
    [poolData]
  );

  // Before the early returns below, so the hook order stays stable across the
  // loading, error and empty states.
  const { page, setPage, totalPages, pageStart, pageItems } = usePagination(players, PAGE_SIZE);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState message="Failed to load accuracy." />;
  if (!data || !model) {
    return (
      <EmptyState
        title="No gameweek scored yet"
        message="Results appear the morning after a gameweek finishes."
      />
    );
  }

  // Each model has its own XI from this gameweek on. Gameweeks scored before
  // per-model logging began have only the default model's, held at the top
  // level, so fall back to that for the model that produced it.
  const xi = model?.xi ?? (selected === data.defaultModel ? data.xi : null);
  const margin = xi && xi.average_manager != null ? xi.points - xi.average_manager : null;
  const phase = gameweekPhase(gwData?.predicted_gw, gwData?.deadline);
  const context = seasonContext(data.gameweek, data.final, phase.gw, phase.locked);
  const played = playedOn(data.played, data.deadline);

  return (
    <div className="space-y-6 stagger">
      <div>
        {/* The selector governs this whole page: the totals, the track, both
            pitches and the table. Beside the table heading it read as a table
            filter, so changing it meant scrolling past the result, switching,
            and scrolling back up to see what moved. It also has to live
            outside the result block below, which does not render for a model
            with no logged eleven; inside it, the control would vanish and
            leave no way back. */}
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-xl font-bold text-surface-900">Gameweek {data.gameweek} results</h2>
            {/* "Gameweek 14" means nothing to someone who does not track the
                numbering; the dates say which weekend these results are from.
                Beside the heading because they qualify it, not the page. */}
            {played && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-surface-300 bg-white px-3 py-1 text-sm text-surface-600 shadow-sm">
                <svg
                  className="h-3.5 w-3.5 text-surface-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                {played.verb} <span className="font-semibold text-surface-800">{played.dates}</span>
              </span>
            )}
            {!data.final && <span className="badge badge-warning">provisional</span>}
          </div>
          <label className="flex min-w-0 max-w-full items-center gap-2">
            <span className="field-label">Model</span>
            <select
              value={selected}
              onChange={(e) => setModelId(e.target.value)}
              className="select-field"
            >
              {modelIds.map((id) => (
                <option key={id} value={id}>
                  {data.names[id] ?? id}
                </option>
              ))}
            </select>
          </label>
        </div>
        {/* Said out loud rather than put in a title attribute: a reader on a
            phone has no way to hover, and this one changes how much they should
            trust the numbers below. */}
        {!data.final && (
          <p className="text-sm text-surface-600 mt-2">
            Bonus points can still change until FPL signs off the gameweek.
          </p>
        )}
        {/* Where the season is now, set apart from the heading's own facts:
            it is about other gameweeks, not the one these results cover. */}
        <SeasonStrip
          context={context}
          calendar={data.calendar}
          matches={data.matches}
          updatedAt={data.updated_at}
          deadline={gwData?.deadline}
        />
      </div>

      <ModelWinner
        models={data.models}
        names={data.names}
        selected={selected}
        onSelect={showTeamsOf}
      />

      {!xi && (
        <p
          ref={teamsRef}
          tabIndex={-1}
          className="scroll-mt-16 text-sm text-surface-500 py-5 border-y border-surface-200"
        >
          No team was recorded for{" "}
          <span className="text-surface-700">{data.names[selected] ?? selected}</span> in gameweek{" "}
          {data.gameweek}. Only the published model's team was logged before this gameweek.
        </p>
      )}

      {xi && (
        /* The outcome before the statistics. The ranking score says the model
           orders players well; this says whether fielding the team it picked
           would actually have beaten the field.

           The three totals sit side by side at the same size, because the
           question is how they compare, and three separate sentences made the
           reader hold two numbers in their head to answer it. The track does
           the rest: 61 against 55 and 139 is "just above average and nowhere
           near the top", which the digits alone do not show. */
        <div className="py-6 border-y border-surface-200 text-center">
          <p className="section-label">{data.names[selected] ?? selected} picked</p>

          <div className="mt-4 flex items-start justify-center gap-10 sm:gap-16 flex-wrap">
            <XiTotal value={xi.points} label="this eleven" hero />
            {xi.average_manager != null && (
              <XiTotal value={xi.average_manager} label="average manager" />
            )}
            {xi.highest != null && <XiTotal value={xi.highest} label="best in the world" />}
          </div>

          {margin != null && (
            <p
              className={`mt-3 text-sm font-semibold ${
                margin > 0
                  ? "text-success-400"
                  : margin < 0
                    ? "text-danger-400"
                    : "text-surface-500"
              }`}
            >
              {margin > 0
                ? `${margin} ahead of the average manager`
                : margin < 0
                  ? `${-margin} behind the average manager`
                  : "level with the average manager"}
            </p>
          )}

          <XiTrack points={xi.points} average={xi.average_manager} highest={xi.highest} />

          <div
            ref={teamsRef}
            tabIndex={-1}
            className="mt-6 scroll-mt-16 pt-5 border-t border-surface-200"
          >
            {/* Two pitches, either or both. Open together they sit side by
                side on a wide screen, which is the only way to actually
                compare them: the question is which players hindsight would
                have picked instead, and that is a visual answer. */}
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <PitchToggle
                open={showPitch}
                onClick={() => setShowPitch((v) => !v)}
                controls="accuracy-xi-pitch"
                points={xi.points}
              >
                The 11 that this model chose
              </PitchToggle>
              {best && (
                <PitchToggle
                  open={showBest}
                  onClick={() => setShowBest((v) => !v)}
                  controls="accuracy-best-pitch"
                  points={best.points}
                >
                  The best 11 that gameweek
                </PitchToggle>
              )}
            </div>

            {/* Both open sit side by side on a wide screen; one open takes the
                full width. The gap is padding inside each panel, so a shut one
                adds no space. */}
            <div
              className={`grid text-left ${showPitch && showBest ? "xl:grid-cols-2 xl:gap-x-4" : ""}`}
            >
              <Collapse open={showPitch} id="accuracy-xi-pitch" className="pt-4">
                <XiPitch
                  players={xi.players}
                  teamById={teamById}
                  title={`${data.names[selected] ?? selected} picked`}
                  points={xi.points}
                />
              </Collapse>
              {best && (
                <Collapse open={showBest} id="accuracy-best-pitch" className="pt-4">
                  <XiPitch
                    players={best.players}
                    teamById={teamById}
                    title={`Best possible, ${best.formation}`}
                    points={best.points}
                  />
                </Collapse>
              )}
            </div>
          </div>
        </div>
      )}

      {data.history?.length > 0 && (
        <div className="text-center">
          <PitchToggle
            open={showSeason}
            onClick={() => setShowSeason((v) => !v)}
            controls="accuracy-season"
          >
            How it has done all season
          </PitchToggle>

          <Collapse open={showSeason} id="accuracy-season" className="pt-4 text-left">
            <SeasonHistory
              weeks={data.history}
              modelId={selected}
              modelIds={modelIds}
              names={data.names}
              onModelChange={setModelId}
            />
          </Collapse>
        </div>
      )}

      <div>
        <h2 ref={tableHeadingRef} tabIndex={-1} className="section-label">
          Every player, by model
        </h2>
        <p className="note mt-1">How close each prediction was to what the player really scored.</p>
      </div>

      {/* The position tabs and the search share a row and a bottom border, so
          they read as one set of controls over the table below. 670 rows at 50
          a page is 14 pages, which is more than anyone pages through to find
          one player. */}
      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-surface-200">
        <div className="flex items-center gap-0">
          {POSITIONS.map((pos) => (
            <button
              key={pos}
              onClick={() => setPositionFilter(pos)}
              className={`relative px-3 py-2 text-xs font-medium transition-colors ${
                positionFilter === pos
                  ? "text-surface-900"
                  : "text-surface-500 hover:text-surface-700"
              }`}
            >
              {pos}
              {positionFilter === pos && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-brand-600" />
              )}
            </button>
          ))}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={(v) => {
            setSearchQuery(v);
            setPage(1);
          }}
          label="Search players"
          className="w-full sm:w-64"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-surface-300">
              <th scope="col" className="table-header text-left py-2.5 px-3">
                #
              </th>
              <th scope="col" className="table-header text-left py-2.5 px-3">
                Player
              </th>
              <th scope="col" className="table-header text-right py-2.5 px-3">
                Predicted
              </th>
              <th scope="col" className="table-header text-right py-2.5 px-3">
                Actual
              </th>
              {/* The colours are the whole point of this column, so the key
                  sits under the table where everyone can read it. */}
              <th scope="col" className="table-header text-right py-2.5 px-3">
                Diff
              </th>
              <th scope="col" className="table-header text-right py-2.5 px-3">
                Mins
              </th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((p, i) => {
              const diff = p.actual == null ? null : p.actual - p.predicted;
              return (
                <tr
                  key={p.element}
                  onClick={() => navigate(`/player/${p.element}`)}
                  className="border-b border-surface-200 hover:bg-surface-200/40 cursor-pointer transition-colors"
                >
                  <td className="py-2 px-3 text-xs text-surface-400 font-data tabular-nums">
                    {pageStart + i + 1}
                  </td>
                  <td className="py-2 px-3">
                    {/* A Link, not a span, so keyboard users can reach it. The row
                        click stays for mouse users; stopPropagation prevents the
                        two from navigating twice. */}
                    <Link
                      to={`/player/${p.element}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-sm text-surface-900 hover:text-brand-700 transition-colors"
                    >
                      {p.name}
                    </Link>
                    {p.position && (
                      <span className={`ml-2 text-2xs font-medium ${POSITION_COLORS[p.position]}`}>
                        {p.position}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-data tabular-nums text-sm text-surface-700">
                    {p.predicted.toFixed(1)}
                  </td>
                  <td className="py-2 px-3 text-right font-data tabular-nums text-sm text-surface-900">
                    {p.actual ?? "—"}
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-data tabular-nums text-sm ${diff == null ? "text-surface-400" : diffClass(diff)}`}
                  >
                    {diff == null ? "—" : `${diff > 0 ? "+" : ""}${diff.toFixed(1)}`}
                  </td>
                  <td className="py-2 px-3 text-right font-data tabular-nums text-xs text-surface-500">
                    {p.minutes ?? "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <p className="note mt-3">
          Diff is actual minus predicted. <span className="text-success-400">Green</span> means the
          player scored 3 or more above the prediction, <span className="text-danger-400">red</span>{" "}
          3 or more below.
        </p>

        <Pagination
          page={page}
          totalPages={totalPages}
          pageStart={pageStart}
          pageSize={PAGE_SIZE}
          total={players.length}
          onChange={(nextPage) => {
            setPage(nextPage);
            tableHeadingRef.current?.scrollIntoView();
            tableHeadingRef.current?.focus({ preventScroll: true });
          }}
        />
      </div>
    </div>
  );
}
