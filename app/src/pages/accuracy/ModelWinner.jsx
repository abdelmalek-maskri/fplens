import { useId, useState } from "react";
import { rankModels } from "./rankModels";

const joinNames = (names) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * Which model's eleven scored most this gameweek, with the full ranking behind
 * a link. The model select shows one model at a time, so without this the only
 * way to find the winner was to try all nine. Each row switches the page to
 * its model, and the list stays open so the next one is a click away.
 */
export default function ModelWinner({ models, names, selected, onSelect }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const ranking = rankModels(models);
  if (!ranking.length) return null;

  const name = (id) => names[id] ?? id;
  const top = ranking.filter((m) => m.place === 1);

  return (
    <div className="text-center text-sm text-surface-600">
      <p>
        <svg
          className="mr-1.5 inline-block h-4 w-4 align-[-3px] text-warning-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 21h8m-4-4v4m-5-17h10v5a5 5 0 01-10 0V4zM7 6H4v2a3 3 0 003 3m10-5h3v2a3 3 0 01-3 3"
          />
        </svg>
        {top.length > 1 ? "Joint top" : "Top"} of {ranking.length} models this gameweek:{" "}
        <span className="font-semibold text-surface-900">
          {joinNames(top.map((m) => name(m.id)))}
        </span>
        , {top[0].points} pts.
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={listId}
          className="link-action ml-2 inline-flex items-center gap-1"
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

      {/* Always mounted, so it can slide shut as well as open: a grid row
          eased between 0fr and 1fr animates to the list's real height, which
          a height transition cannot. Inert while shut, so its buttons are out
          of the tab order and hidden from screen readers. */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
        inert={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <ol
            id={listId}
            className="card mx-auto mt-3 max-w-md divide-y divide-surface-200 text-left"
          >
            {ranking.map((m, i) => {
              const current = m.id === selected;
              return (
                <li
                  key={m.id}
                  className={`transition duration-300 ease-out ${
                    open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
                  }`}
                  style={{ transitionDelay: open ? `${i * 30}ms` : "0ms" }}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(m.id)}
                    aria-current={current || undefined}
                    className={`group flex w-full items-center gap-3 px-4 py-2 text-left transition-colors focus-visible:outline-offset-[-2px] ${
                      current
                        ? "bg-brand-600/10 font-semibold text-surface-900"
                        : "hover:bg-surface-200/60 hover:text-surface-900"
                    }`}
                  >
                    <span className="w-5 font-data tabular-nums text-surface-500">{m.place}</span>
                    <span className="min-w-0 flex-1 truncate">{name(m.id)}</span>
                    <span className="font-data tabular-nums text-surface-900">{m.points} pts</span>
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
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
