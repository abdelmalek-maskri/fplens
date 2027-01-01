import { useId, useState } from "react";
import { rankModels } from "./rankModels";
import Collapse from "../../components/ui/Collapse";

const joinNames = (names) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

// Tints sit on the list's own card, which this component draws, so their
// contrast is fixed: success-700 keeps 5.5:1 on the green and danger-700
// 6.1:1 on the red. The bars use the darker steps because success-500 is
// under 3:1 against the card.
const TONE = {
  above: {
    row: "border-success-700 bg-success-500/10 hover:bg-success-500/20",
    text: "text-success-700",
  },
  below: {
    row: "border-danger-600 bg-danger-500/10 hover:bg-danger-500/20",
    text: "text-danger-700",
  },
  level: { row: "border-transparent hover:bg-surface-200/60", text: "text-surface-900" },
};

/**
 * Where the average FPL manager's score falls in the ranking. Hidden from
 * screen readers, which hear each row's distance from it instead.
 */
function AverageLine({ points }) {
  return (
    <li aria-hidden="true" className="flex items-center gap-3 bg-surface-100 px-4 py-1.5">
      <span className="h-0 flex-1 border-t-2 border-dashed border-surface-500" />
      <span className="whitespace-nowrap text-xs font-semibold text-surface-700">
        Average manager · {points} pts
      </span>
      <span className="h-0 flex-1 border-t-2 border-dashed border-surface-500" />
    </li>
  );
}

/**
 * Which model's eleven scored most this gameweek, with the full ranking behind
 * a link. The model select shows one model at a time, so without this the only
 * way to find the winner was to try all nine. Each row hands its model to
 * the page, which opens that model's eleven, and the list stays open so the
 * next one is a click away.
 */
export default function ModelWinner({ models, names, selected, onSelect }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const ranking = rankModels(models);
  if (!ranking.length) return null;

  const name = (id) => names[id] ?? id;
  const top = ranking.filter((m) => m.place === 1);
  // Every model's XI is scored against the same gameweek, so any one of them
  // carries the average manager's score; null when FPL has not published it.
  const average = Object.values(models ?? {}).find((m) => Number.isFinite(m?.xi?.average_manager))
    ?.xi.average_manager;
  const hasAverage = Number.isFinite(average);
  // The line goes after the last model that beat the average, so a model on
  // exactly the average sits below it, uncoloured.
  const lineAt = hasAverage ? ranking.filter((m) => m.points > average).length : -1;

  return (
    <div className="text-center text-base font-medium text-surface-800">
      <p>
        <svg
          className="mr-2 inline-block h-5 w-5 align-[-4px] text-warning-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2.25}
            d="M8 21h8m-4-4v4m-5-17h10v5a5 5 0 01-10 0V4zM7 6H4v2a3 3 0 003 3m10-5h3v2a3 3 0 01-3 3"
          />
        </svg>
        {top.length > 1 ? "Joint top" : "Top"} of {ranking.length} models this gameweek:{" "}
        <span className="font-bold text-surface-900">{joinNames(top.map((m) => name(m.id)))}</span>,{" "}
        <span className="font-bold tabular-nums text-surface-900">{top[0].points} pts</span>.
        {/* Solid steps rather than tints: the line sits on whatever the page
            behind it is, and brand-700 keeps 4.8:1 on brand-100 at its palest. */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={listId}
          className={`ml-3 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 align-middle text-sm font-semibold transition-colors ${
            open
              ? "border-brand-700 bg-brand-700 text-white hover:border-brand-800 hover:bg-brand-800"
              : "border-brand-700 bg-brand-50 text-brand-700 hover:border-brand-800 hover:bg-brand-100"
          }`}
        >
          {open ? "Hide the ranking" : "See the ranking"}
          <svg
            className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </p>

      <Collapse open={open} id={listId}>
        <ol className="card mx-auto mt-3 max-w-lg divide-y divide-surface-200 text-left">
          {ranking.flatMap((m, i) => {
            const current = m.id === selected;
            const diff = hasAverage ? m.points - average : 0;
            const tone = !hasAverage || diff === 0 ? "level" : diff > 0 ? "above" : "below";
            const row = (
              // A keyframe rather than a transition: the rows mount already
              // open on first use, and a transition needs a state to leave.
              <li
                key={m.id}
                className={open ? "animate-drop-in" : ""}
                style={{ animationDelay: `${i * 30}ms` }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(m.id)}
                  aria-current={current || undefined}
                  className={`group flex w-full items-center gap-3 border-l-4 px-4 py-2 text-left transition-colors focus-visible:outline-offset-[-2px] ${TONE[tone].row} ${
                    current
                      ? "font-semibold text-surface-900 ring-2 ring-inset ring-brand-700"
                      : "hover:text-surface-900"
                  }`}
                >
                  <span className="w-5 font-data tabular-nums text-surface-500">{m.place}</span>
                  <span className="min-w-0 flex-1 truncate">{name(m.id)}</span>
                  {hasAverage && (
                    <span
                      className={`w-9 text-right font-data text-xs font-semibold tabular-nums ${TONE[tone].text}`}
                    >
                      {diff > 0 ? "+" : diff < 0 ? "−" : "±"}
                      {Math.abs(diff)}
                      <span className="sr-only">
                        {tone === "level" ? " level with" : ` ${tone}`} the average manager
                      </span>
                    </span>
                  )}
                  <span className={`font-data font-semibold tabular-nums ${TONE[tone].text}`}>
                    {m.points} pts
                  </span>
                  <svg
                    className={`h-3.5 w-3.5 shrink-0 transition ${
                      current
                        ? "text-brand-700"
                        : "-translate-x-1 text-surface-500 opacity-0 group-hover:translate-x-0 group-hover:opacity-100"
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d={current ? "M5 13l4 4L19 7" : "M9 5l7 7-7 7"}
                    />
                  </svg>
                </button>
              </li>
            );
            if (i !== lineAt) return [row];
            return [<AverageLine key="average" points={average} />, row];
          })}
          {lineAt === ranking.length && <AverageLine points={average} />}
        </ol>
      </Collapse>
    </div>
  );
}
