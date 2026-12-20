import TeamBadge from "../../components/badges/TeamBadge";

const dayOf = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
    : "Date to be confirmed";

const timeOf = (iso) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function groupByDay(matches) {
  const groups = new Map();
  for (const m of matches) {
    const key = dayOf(m.kickoff);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  return [...groups.entries()];
}

/**
 * The middle of a row: the score once a match has started, else its kickoff.
 *
 * A score with the match unfinished is marked as in progress, because it is
 * only as new as the job's last run and may not be the final one.
 */
function Middle({ match }) {
  if (match.home_score == null || match.away_score == null) {
    return (
      <span className="w-16 shrink-0 rounded bg-surface-200 py-1 text-center font-data text-xs tabular-nums text-surface-600">
        {match.kickoff ? timeOf(match.kickoff) : "TBC"}
      </span>
    );
  }
  return (
    <span className="flex w-16 shrink-0 flex-col items-center">
      <span
        className={`w-full rounded py-1 text-center font-data text-sm font-bold tabular-nums ${
          match.finished ? "bg-surface-800 text-white" : "bg-warning-500/15 text-warning-700"
        }`}
      >
        <span className="sr-only">Score </span>
        {match.home_score} : {match.away_score}
      </span>
      {!match.finished && <span className="mt-0.5 text-2xs text-warning-700">in progress</span>}
    </span>
  );
}

function Row({ match }) {
  return (
    <div className="flex items-center gap-2 border-b border-surface-200/70 py-2">
      <div className="flex flex-1 items-center justify-end gap-2">
        <TeamBadge team={match.home} size="sm" />
      </div>
      <Middle match={match} />
      <div className="flex flex-1 items-center gap-2">
        <TeamBadge team={match.away} size="sm" />
      </div>
    </div>
  );
}

/**
 * A gameweek's matches: scores for the ones played, kickoff times for the rest.
 *
 * Laid out like the dashboard's fixture list, so a reader who has seen one
 * reads the other. It is not that component, which shows difficulty ratings
 * for a gameweek not yet played and has no scores to show.
 */
export default function MatchList({ matches }) {
  const days = groupByDay(matches);
  return (
    <div className="space-y-4">
      {days.map(([day, list]) => (
        <div key={day}>
          <p className="section-label">{day}</p>
          <div className="mt-1 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((m) => (
              <Row key={`${m.home}-${m.away}`} match={m} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
