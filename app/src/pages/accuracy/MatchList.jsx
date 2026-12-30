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

const Ball = () => (
  <svg className="h-3 w-3 shrink-0 text-surface-700" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 5.2l2.6 1.9-1 3H6.4l-1-3z" fill="currentColor" />
  </svg>
);

const AssistMark = () => (
  <span
    aria-hidden="true"
    className="inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-sm border border-surface-500 text-[0.5rem] font-bold leading-none text-surface-500"
  >
    A
  </span>
);

/**
 * One side's goals and assists, under that side's badge.
 *
 * Goals lead, darker and marked with a ball; assists follow, lighter and
 * marked "A", so the two read apart at a glance. The marks sit on the side
 * nearest the score, mirrored for the home team, so they line up in a column
 * either side of it. FPL gives no minutes and does not say which assist made
 * which goal, so each is a count per player rather than a pairing.
 */
function Involvements({ goals, assists, side, team }) {
  if (!goals.length && !assists.length) return <div className="flex-1" />;
  const home = side === "home";
  const line = `flex items-center gap-1 ${home ? "flex-row-reverse" : ""}`;
  return (
    <div className="flex-1 space-y-1 text-2xs leading-tight">
      {goals.length > 0 && (
        <ul aria-label={`${team} goals`} className="space-y-0.5 font-medium text-surface-700">
          {goals.map((g) => (
            <li key={`${g.name}-${g.own_goal}`} className={line}>
              <Ball />
              <span>
                {g.name}
                {g.goals > 1 && ` ×${g.goals}`}
                {g.own_goal && " (OG)"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {assists.length > 0 && (
        <ul aria-label={`${team} assists`} className="space-y-0.5 text-surface-500">
          {assists.map((a) => (
            <li key={a.name} className={line}>
              <AssistMark />
              <span>
                {a.name}
                {a.assists > 1 && ` ×${a.assists}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ match }) {
  // Older snapshots predate scorers and assists, so a missing list reads as none.
  const homeGoals = match.home_scorers ?? [];
  const awayGoals = match.away_scorers ?? [];
  const homeAssists = match.home_assists ?? [];
  const awayAssists = match.away_assists ?? [];
  const any = homeGoals.length + awayGoals.length + homeAssists.length + awayAssists.length > 0;
  return (
    <div className="border-b border-surface-200/70 py-2">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center justify-end gap-2">
          <TeamBadge team={match.home} size="sm" />
        </div>
        <Middle match={match} />
        <div className="flex flex-1 items-center gap-2">
          <TeamBadge team={match.away} size="sm" />
        </div>
      </div>
      {any && (
        <div className="mt-1.5 flex gap-2">
          <Involvements goals={homeGoals} assists={homeAssists} side="home" team={match.home} />
          <span className="w-16 shrink-0" />
          <Involvements goals={awayGoals} assists={awayAssists} side="away" team={match.away} />
        </div>
      )}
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
