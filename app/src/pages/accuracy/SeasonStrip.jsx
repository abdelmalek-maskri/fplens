import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { playedOn } from "./playedOn";
import MatchList from "./MatchList";
import Collapse from "../../components/ui/Collapse";

const Strong = ({ children }) => <span className="font-semibold text-surface-800">{children}</span>;

const deadlineText = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} at ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

/**
 * Where the season stands, beside the scored gameweek: on the left what has
 * been played but not scored yet, on the right what comes next.
 *
 * Split in two because they answer different questions. The left explains
 * why the results above are not the latest gameweek; the right is where to
 * go now. Each carries dates, since a gameweek number alone does not say
 * which weekend it was.
 *
 * `calendar` maps gameweek number to its first and last kickoff, written by
 * the accuracy job. Absent on a file written before the job recorded it, in
 * which case the dates are left out rather than guessed.
 *
 * `matches` holds the matches of those same unscored gameweeks, behind a
 * button beside the sentence about them: "being played" invites the question
 * of how it is going, and the answer should be one click away, not on another
 * site. Scores are as of the job's last run, `updatedAt`, and say so.
 */
export default function SeasonStrip({
  context,
  calendar,
  matches,
  updatedAt,
  deadline,
  now = Date.now(),
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { note, next, inPlay, unchecked } = context;
  const ahead = next ?? inPlay;
  if (!note && ahead == null) return null;

  // The gameweeks the strip calls played or in play, and which have a match
  // list on record. Files written before the job recorded matches have none.
  // Both can apply at once: GW15 played but not scored while GW16 is already
  // in play. One button then opens all of them, each under its own heading.
  const gameweeks = [
    ...(unchecked
      ? Array.from({ length: unchecked[1] - unchecked[0] + 1 }, (_, i) => unchecked[0] + i)
      : []),
    ...(inPlay != null ? [inPlay] : []),
  ];
  const listed = gameweeks.filter((gw) => matches?.[gw]?.length);
  const toggle = listed.length > 0 && (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      aria-controls={panelId}
      className="ml-2 inline-flex items-center gap-1 rounded-full border border-surface-300 bg-white px-3 py-0.5 text-xs font-semibold text-surface-700 shadow-sm transition hover:border-brand-600 hover:text-surface-900"
    >
      {open ? "Hide matches" : "Matches"}
      <svg
        className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );

  let left = note && <span>{note}</span>;
  if (unchecked) {
    const [first, last] = unchecked;
    const from = calendar?.[first]?.from;
    const to = calendar?.[last]?.to;
    const dates = from && to ? playedOn({ from, to })?.dates : null;
    const one = first === last;
    const label = one ? `Gameweek ${first}` : `Gameweeks ${first} to ${last}`;
    const ended = to && new Date(to).getTime() < now;
    // Plain sentences rather than fragments joined by dots, which read as a
    // list of labels instead of telling the reader what is going on.
    left = (
      <span>
        {label}{" "}
        {!dates ? (
          <>{one ? "has" : "have"} been played.</>
        ) : ended ? (
          <>
            {one ? "was" : "were"} played <Strong>{dates}</Strong>.
          </>
        ) : (
          <>
            {one ? "is" : "are"} being played <Strong>{dates}</Strong>.
          </>
        )}{" "}
        {ended || !dates ? "Results are not checked yet." : "Results will show once it ends."}
        {toggle}
      </span>
    );
  }

  let right = null;
  if (next != null) {
    const when = deadlineText(deadline);
    right = (
      <span>
        Gameweek <Strong>{next}</Strong> is next
        {when && (
          <>
            , deadline <Strong>{when}</Strong>
          </>
        )}
        .
      </span>
    );
  } else if (inPlay != null) {
    const to = calendar?.[inPlay]?.to;
    const ends = to ? playedOn({ from: to, to })?.dates : null;
    right = (
      <span>
        Gameweek <Strong>{inPlay}</Strong> is being played
        {ends && (
          <>
            {" "}
            and ends <Strong>{ends}</Strong>
          </>
        )}
        .{!unchecked && toggle}
      </span>
    );
  }

  // One half alone is centred. Pushed to the right edge, it left the strip
  // looking as if its other half had failed to load.
  const both = Boolean(left && right);

  const asOf = updatedAt && new Date(updatedAt);

  return (
    <div className="mt-4 rounded-lg bg-surface-200/70 text-sm text-surface-600">
      <div
        className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-5 ${
          both ? "" : "items-center text-center sm:justify-center"
        }`}
      >
        {left && <div className="min-w-0">{left}</div>}
        {right && (
          // A rule, not just a gap: the two halves are about different
          // gameweeks, and run together they read as one sentence.
          <div
            className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${
              both
                ? "border-t border-surface-300 pt-2 sm:ml-auto sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0"
                : "justify-center"
            }`}
          >
            {right}
            <Link to="/" className="link-action font-semibold">
              See its predictions →
            </Link>
          </div>
        )}
      </div>
      <Collapse
        open={open}
        id={panelId}
        className="space-y-5 border-t border-surface-300 px-4 pb-4 pt-3 text-left"
      >
        {listed.map((gw) => (
          <div key={gw}>
            {listed.length > 1 && (
              <p className="mb-2 font-semibold text-surface-800">Gameweek {gw}</p>
            )}
            <MatchList matches={matches[gw]} />
          </div>
        ))}
        {asOf && !Number.isNaN(asOf.getTime()) && (
          <p className="note">
            Scores as of{" "}
            {asOf.toLocaleDateString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}{" "}
            at {asOf.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}, when the
            site last updated.
          </p>
        )}
      </Collapse>
    </div>
  );
}
