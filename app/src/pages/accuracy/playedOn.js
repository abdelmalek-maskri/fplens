const day = (d, withMonth) =>
  d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    ...(withMonth ? { month: "short" } : {}),
  });

/**
 * When the scored gameweek was played, short enough for a pill by the heading.
 *
 * `played` holds the first and last kickoff, written by the job. Results
 * scored before the job recorded them have only the deadline, and the first
 * match falls on the deadline's day, so that stands in as the start.
 *
 * Returns the verb apart from the dates, so the pill can set the dates in
 * bold without "from" reading as part of them.
 *
 * The month is named once when both ends share it: "Sat 5 to Mon 7 Dec", not
 * "Sat 5 Dec to Mon 7 Dec".
 */
export function playedOn(played, deadline) {
  const from = new Date(played?.from ?? deadline);
  if (Number.isNaN(from.getTime())) return null;

  const to = played?.to ? new Date(played.to) : null;
  if (!to || Number.isNaN(to.getTime())) return { verb: "Played from", dates: day(from, true) };
  if (from.toDateString() === to.toDateString()) return { verb: "Played", dates: day(from, true) };

  const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear();
  return { verb: "Played", dates: `${day(from, !sameMonth)} to ${day(to, true)}` };
}
