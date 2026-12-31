/**
 * Every gameweek this season, for the chosen model.
 *
 * An earlier version plotted Spearman rho on a 0.55 to 0.80 axis, which is the
 * right measure shown in a way no FPL player has reason to read. This shows
 * points, the one unit the game is actually scored in. Rho still decides the
 * order of the table below; it is not the thing to put on a chart here.
 *
 * Drawn as inline SVG like the insights charts, rather than adding a charting
 * dependency for two small plots.
 */

const PAD_L = 34;
const PAD_R = 10;
const PAD_T = 12;
const PAD_B = 22;
const PLOT_W = 460;
const PLOT_H = 150;
const W = PAD_L + PLOT_W + PAD_R;
const H = PAD_T + PLOT_H + PAD_B;

// Emerald against sky blue, rather than the emerald against grey this started
// as: grey read as "no data" next to a coloured bar instead of as the other
// half of the comparison. Two hues, both saturated, so neither looks inert.
const MINE = "fill-brand-600";
const THEIRS = "fill-info-500";

function Swatch({ className, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-sm ${className}`} />
      {children}
    </span>
  );
}

function Gridline({ y, label }) {
  return (
    <g>
      <line
        x1={PAD_L}
        x2={PAD_L + PLOT_W}
        y1={y}
        y2={y}
        stroke="currentColor"
        className="text-surface-300"
        strokeWidth={1}
      />
      <text x={PAD_L - 6} y={y + 3} textAnchor="end" className="fill-surface-500" fontSize={10}>
        {label}
      </text>
    </g>
  );
}

/**
 * This model's eleven against the average manager, week by week.
 *
 * Paired bars rather than two lines: the question is which of the two is
 * taller in a given week, not the shape of either series over time.
 *
 * A week where this model has no eleven on record draws the average alone,
 * because per-model XI logging started partway through the season and filling
 * the gap with the default model's team would credit the wrong model.
 */
function WeeklyPoints({ weeks, modelId }) {
  const mineOf = (w) =>
    Number.isFinite(w.models[modelId]?.points) ? w.models[modelId].points : null;
  const hi = Math.max(...weeks.flatMap((w) => [mineOf(w) ?? 0, w.xi.average_manager]), 1);
  const slot = PLOT_W / weeks.length;
  const barW = Math.min(16, slot / 2.6);
  const toY = (v) => PAD_T + PLOT_H - (v / hi) * PLOT_H;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Points each gameweek against the average manager"
    >
      {[0, Math.round(hi / 2), hi].map((t) => (
        <Gridline key={t} y={toY(t)} label={t} />
      ))}
      {weeks.map((w, i) => {
        const mid = PAD_L + slot * (i + 0.5);
        const mine = mineOf(w);
        return (
          <g key={w.gameweek}>
            {mine !== null && (
              <rect
                x={mid - barW - 1.5}
                y={toY(mine)}
                width={barW}
                height={PAD_T + PLOT_H - toY(mine)}
                className={MINE}
                rx={1.5}
              />
            )}
            <rect
              x={mid + 1.5}
              y={toY(w.xi.average_manager)}
              width={barW}
              height={PAD_T + PLOT_H - toY(w.xi.average_manager)}
              className={THEIRS}
              rx={1.5}
            />
            <text
              x={mid}
              y={H - 6}
              textAnchor="middle"
              className="fill-surface-500 font-data"
              fontSize={10}
            >
              {w.gameweek}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Every model's total, over the gameweeks all of them have on record.
 *
 * Only the common weeks, because the default model has been logging its eleven
 * for longer than the rest and a total over more weeks would win by turning up.
 */
function ModelTotals({ rows, modelId, averageTotal }) {
  const rowH = 24;
  const labelW = 215;
  const barMax = 250;
  const hi = Math.max(...rows.map((r) => r.total), averageTotal, 1);
  const svgH = rows.length * rowH + 18;
  const toW = (v) => (v / hi) * barMax;

  return (
    <svg
      viewBox={`0 0 ${labelW + barMax + 48} ${svgH}`}
      className="w-full"
      role="img"
      aria-label="Each model's total over the same gameweeks"
    >
      {/* Where the average manager landed over the same weeks. A tenth bar
          would dominate the chart; a line says the same thing and leaves the
          models comparable to each other. */}
      <line
        x1={labelW + toW(averageTotal)}
        x2={labelW + toW(averageTotal)}
        y1={0}
        y2={svgH - 12}
        stroke="currentColor"
        className="text-info-500"
        strokeWidth={2}
        strokeDasharray="3 3"
      />
      <text
        x={labelW + toW(averageTotal)}
        y={svgH - 1}
        textAnchor="middle"
        className="fill-info-600 font-semibold"
        fontSize={9}
      >
        avg {averageTotal}
      </text>
      {rows.map((r, i) => {
        const y = i * rowH + 4;
        const chosen = r.id === modelId;
        return (
          <g key={r.id}>
            <text
              x={labelW - 8}
              y={y + 12}
              textAnchor="end"
              className={chosen ? "fill-surface-900 font-semibold" : "fill-surface-600"}
              fontSize={11}
            >
              {r.name}
            </text>
            <rect
              x={labelW}
              y={y}
              width={toW(r.total)}
              height={15}
              className={chosen ? MINE : "fill-surface-400"}
              rx={2}
            />
            <text
              x={labelW + barMax + 44}
              y={y + 12}
              textAnchor="end"
              className={chosen ? "fill-surface-900 font-semibold" : "fill-surface-600"}
              fontSize={11}
            >
              {r.total}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Figure({ value, unit, label, className }) {
  return (
    <div>
      <p className={`font-data text-3xl font-bold tabular-nums ${className}`}>
        {value}
        {unit && <span className="ml-1 text-base font-semibold">{unit}</span>}
      </p>
      <p className="text-xs uppercase tracking-wide text-surface-500">{label}</p>
    </div>
  );
}

export default function SeasonHistory({ weeks, modelId, modelIds, names, onModelChange }) {
  if (!weeks?.length) return null;

  const modelName = names[modelId] ?? modelId;

  // Only the gameweeks every model has an eleven for, so the totals compare
  // like with like: per-model XI logging started partway through the season,
  // and a longer record would otherwise win by turning up.
  const ids = Object.keys(weeks[weeks.length - 1].models);
  const common = weeks.filter(
    (w) =>
      Number.isFinite(w.xi?.average_manager) &&
      ids.every((id) => Number.isFinite(w.models[id]?.points))
  );
  if (!common.length) return null;
  const rows = ids
    .map((id) => ({
      id,
      name: names[id] ?? id,
      total: common.reduce((sum, w) => sum + w.models[id].points, 0),
    }))
    .sort((a, b) => b.total - a.total);
  const average = common.reduce((sum, w) => sum + w.xi.average_manager, 0);
  const mineTotal = common.reduce((sum, w) => sum + w.models[modelId].points, 0);
  const ahead = common.filter((w) => w.models[modelId].points > w.xi.average_manager).length;

  return (
    <div className="card p-5">
      {/* Figures, not a paragraph. The earlier version said all of this in
          four lines of prose, which is four lines nobody reads on a page they
          opened to see a chart. */}
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <Figure
            value={mineTotal}
            unit="pts"
            label="Scored by this model's eleven"
            className="text-brand-700"
          />
          <Figure
            value={average}
            unit="pts"
            label="Scored by the average manager"
            className="text-info-600"
          />
          <Figure
            value={`${ahead} of ${common.length}`}
            label="Gameweeks it beat the average"
            className="text-surface-900"
          />
        </div>

        <label className="flex min-w-0 max-w-full items-center gap-2">
          <span className="field-label">Model</span>
          <select
            value={modelId}
            onChange={(e) => onModelChange(e.target.value)}
            className="select-field"
          >
            {modelIds.map((id) => (
              <option key={id} value={id}>
                {names[id] ?? id}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 grid gap-8 border-t border-surface-300/60 pt-5 xl:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-surface-900">Points each gameweek</p>
          <p className="note mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            <Swatch className="bg-brand-600">{modelName}</Swatch>
            <Swatch className="bg-info-500">Average manager</Swatch>
          </p>
          <div className="mt-3">
            <WeeklyPoints weeks={common} modelId={modelId} />
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold text-surface-900">Season total, every model</p>
          <p className="note mt-1">Every model, same {common.length} gameweeks.</p>
          <div className="mt-3">
            <ModelTotals rows={rows} modelId={modelId} averageTotal={average} />
          </div>
        </div>
      </div>

      {/* The one caveat that cannot be dropped: these teams were never
          actually entered, so the totals are what the model would have taken,
          not what it did. */}
      <p className="note mt-4 border-t border-surface-300/60 pt-3">
        No one played these elevens. Each is the team that model would have picked before the
        deadline, scored afterwards. The average manager is FPL&apos;s own figure for the gameweek.
        Earlier gameweeks are left out: only one model has an eleven on record for them, so
        including them would compare different runs.
      </p>
    </div>
  );
}
