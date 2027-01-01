import Jersey from "../../components/ui/Jersey";
import PitchLayout from "../../components/pitch/PitchLayout";

const ROWS = ["GK", "DEF", "MID", "FWD"];

/**
 * The eleven a model picked, laid out on a pitch, showing what each one scored.
 *
 * Not components/pitch/PitchView, which this looked like a job for. That one
 * renders a squad: it needs team_name, predicted_points and opponent_name, and
 * draws a substitutes bench underneath. The accuracy log keeps none of those,
 * only element, name, position, actual and captain, so PitchView would read
 * undefined.toFixed and there is no bench to draw.
 *
 * PitchLayout and Jersey are shared, so the pitch still looks like the one on
 * My Team.
 */
export default function XiPitch({ players, teamById, title, points }) {
  const byRow = ROWS.map((pos) => players.filter((p) => p.position === pos)).filter(
    (row) => row.length > 0
  );

  return (
    <div className="card overflow-hidden">
      {title && (
        <div className="flex items-baseline justify-between gap-3 px-4 py-2.5 bg-surface-200/60 border-b border-surface-300">
          <span className="section-label">{title}</span>
          {points != null && (
            <span className="font-data tabular-nums font-bold text-surface-900">
              {points} <span className="text-xs font-normal text-surface-600">pts</span>
            </span>
          )}
        </div>
      )}
      {/* The id names the SVG pattern the grass is painted with. A title has
          spaces and brackets, which break url(#...) and paint it black, so only
          letters and digits are kept. */}
      <PitchLayout
        id={`accuracy-xi-${(title ?? "default").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      >
        <div
          className="relative z-10 flex flex-col justify-around px-4 py-8"
          style={{ minHeight: "520px" }}
        >
          {byRow.map((row, i) => (
            <div key={ROWS[i]} className="flex justify-center gap-3 sm:gap-5 lg:gap-8 flex-wrap">
              {row.map((p) => (
                <Player key={p.element} player={p} teamById={teamById} />
              ))}
            </div>
          ))}
        </div>
      </PitchLayout>
    </div>
  );
}

function Player({ player, teamById }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      {/* player.team is the club's short name, added to the accuracy log so
          these are real kits. A snapshot written before that has none, so the
          predictions file fills the gap; Jersey falls back to a neutral grey
          shirt only when neither has it. */}
      <Jersey
        teamName={player.team || teamById?.[player.element]}
        position={player.position}
        isCaptain={player.captain}
        isVice={false}
      />
      <div className="bg-surface-200/95 px-2.5 py-0.5 rounded text-[11px] font-bold text-surface-900 text-center min-w-[72px] max-w-[100px] truncate">
        {player.name}
      </div>
      {/* The score, not a prediction: this pitch is what happened, and the
          same badge on My Team shows what is expected to happen. */}
      <div className="bg-surface-200/80 px-2 py-0.5 rounded text-2xs text-center whitespace-nowrap">
        <span className="font-data tabular-nums font-semibold text-surface-900">
          {player.actual ?? "-"}
        </span>
        <span className="text-surface-600 ml-1">{player.actual === 1 ? "pt" : "pts"}</span>
      </div>
    </div>
  );
}
