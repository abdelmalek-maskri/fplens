import { useMemo } from "react";
import TeamBadge from "../../components/badges/TeamBadge";

// Three ways to find a player worth watching. Each card also shows the
// prediction, since that is what the reader is here to compare.
//
// `hint` exists because the heading alone does not say what the small figure
// under each name is measuring, and the three cards measure three different
// things.
const CATEGORIES = [
  {
    key: "form",
    label: "In form",
    hint: "Scoring best over the last few gameweeks",
    tag: (p) => `form ${p.form.toFixed(1)}`,
    sort: (a, b) => b.form - a.form,
  },
  {
    key: "value",
    label: "Best value",
    hint: "Most predicted points for each £m they cost",
    tag: (p) => `${(p.predicted_points / p.value).toFixed(2)} pts per £m`,
    sort: (a, b) => b.predicted_points / b.value - a.predicted_points / a.value,
  },
  {
    key: "transfers",
    label: "Most transferred in",
    hint: "What other managers are buying this gameweek",
    tag: (p) => `+${Math.round(p.transfers_in / 1000)}k this GW`,
    sort: (a, b) => b.transfers_in - a.transfers_in,
  },
];

function SuggestedSection({ allPlayers, watchedIds, onAdd }) {
  const eligible = useMemo(
    () =>
      allPlayers.filter(
        (p) => !watchedIds.includes(p.element) && p.status === "a" && p.predicted_points > 0
      ),
    [allPlayers, watchedIds]
  );

  if (!eligible.length) return null;

  return (
    <div>
      <span className="section-label">Worth a look</span>
      {/* Capped and centred. The shell has no width limit, so on a wide
          monitor three bare columns stretched far enough that a player's
          predicted points sat hundreds of pixels from their name. */}
      <div className="mt-3 grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CATEGORIES.map((cat) => (
          <div key={cat.key} className="card p-4">
            <p className="text-base font-bold text-surface-900">{cat.label}</p>
            <p className="mt-0.5 text-sm text-surface-500">{cat.hint}</p>

            {/* The right-hand figure was a bare number with nothing naming
                it. On a page of forms, prices and transfer counts, a lone
                5.2 could have been any of them. */}
            <div className="mt-3 flex items-center gap-3 border-b border-surface-300/60 pb-1.5 text-xs uppercase tracking-wide text-surface-500">
              <span className="flex-1">Player</span>
              <span>Pred. pts</span>
              {/* A copy of the Watch button with nothing showing, so the
                  header reserves the same width the button takes in a row.
                  justify-between put the label at the card's right edge,
                  which is where the button sits, not the number. */}
              <span
                aria-hidden="true"
                className="invisible shrink-0 border px-3 py-1.5 text-xs font-semibold"
              >
                + Watch
              </span>
            </div>

            {[...eligible]
              .sort(cat.sort)
              .slice(0, 4)
              .map((p) => (
                <div
                  key={p.element}
                  className="flex items-center gap-3 border-b border-surface-300/40 py-2.5 last:border-0"
                >
                  <TeamBadge team={p.team_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-surface-900">{p.web_name}</p>
                    <p className="text-xs text-surface-500">{cat.tag(p)}</p>
                  </div>
                  <span className="font-data text-lg font-bold tabular-nums text-brand-700">
                    {p.predicted_points.toFixed(1)}
                  </span>
                  <button
                    onClick={() => onAdd(p.element)}
                    aria-label={`Watch ${p.web_name}`}
                    className="shrink-0 rounded-full border border-surface-300 px-3 py-1.5 text-xs font-semibold text-surface-600 transition-colors hover:border-brand-600 hover:bg-brand-600 hover:text-white"
                  >
                    + Watch
                  </button>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default SuggestedSection;
