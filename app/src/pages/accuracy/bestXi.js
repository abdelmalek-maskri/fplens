// Every formation FPL permits, as (defenders, midfielders, forwards). One
// goalkeeper is mandatory, so it is not part of the tuple.
//
// Eight, not the seven in job/solvers.py: that list is missing 5-2-3, which is
// a known gap there. Written out in full rather than imported, because the
// solver works on predicted points for a squad under a budget and this works
// on points already scored with no budget at all.
const FORMATIONS = [
  [3, 4, 3],
  [3, 5, 2],
  [4, 3, 3],
  [4, 4, 2],
  [4, 5, 1],
  [5, 2, 3],
  [5, 3, 2],
  [5, 4, 1],
];

/**
 * The highest-scoring legal eleven from a gameweek, after the fact.
 *
 * What a manager with perfect hindsight would have fielded, which is the
 * ceiling the model's own eleven should be read against. Taking the top N per
 * position in each formation is exact here: with no budget and no club limit,
 * no formation can prefer a lower scorer over a higher one at the same
 * position.
 *
 * The top scorer takes the armband, because the model's total doubles its
 * captain and a ceiling that did not would not be the same measurement.
 *
 * Returns null when nothing has been scored, so the caller can leave the
 * comparison out rather than show an eleven of blanks.
 */
export function bestXi(players) {
  const scored = (players ?? []).filter((p) => typeof p.actual === "number");
  if (scored.length === 0) return null;

  const byPosition = (pos) =>
    scored.filter((p) => p.position === pos).sort((a, b) => b.actual - a.actual);
  const gk = byPosition("GK");
  const def = byPosition("DEF");
  const mid = byPosition("MID");
  const fwd = byPosition("FWD");
  if (gk.length < 1) return null;

  let best = null;
  for (const [nDef, nMid, nFwd] of FORMATIONS) {
    if (def.length < nDef || mid.length < nMid || fwd.length < nFwd) continue;
    const xi = [
      ...gk.slice(0, 1),
      ...def.slice(0, nDef),
      ...mid.slice(0, nMid),
      ...fwd.slice(0, nFwd),
    ];
    const total = xi.reduce((sum, p) => sum + p.actual, 0);
    if (!best || total > best.total) best = { xi, total, formation: `${nDef}-${nMid}-${nFwd}` };
  }
  if (!best) return null;

  const captainId = best.xi.reduce((a, b) => (b.actual > a.actual ? b : a)).element;
  return {
    formation: best.formation,
    points: best.total + best.xi.find((p) => p.element === captainId).actual,
    players: best.xi.map((p) => ({ ...p, captain: p.element === captainId })),
  };
}
