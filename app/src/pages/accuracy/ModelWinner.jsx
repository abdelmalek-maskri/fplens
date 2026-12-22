import { useId, useState } from "react";
import { rankModels } from "./rankModels";

const joinNames = (names) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * Which model's eleven scored most this gameweek, with the full ranking behind
 * a link. The model select shows one model at a time, so without this the only
 * way to find the winner was to try all nine.
 */
export default function ModelWinner({ models, names, selected }) {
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
          className="link-action ml-2"
        >
          {open ? "Hide the ranking" : "See the ranking"}
        </button>
      </p>

      {open && (
        <ol
          id={listId}
          className="card mx-auto mt-3 max-w-md divide-y divide-surface-200 text-left"
        >
          {ranking.map((m) => (
            <li
              key={m.id}
              className={`flex items-center gap-3 px-4 py-2 ${
                m.id === selected ? "bg-brand-600/5 font-semibold text-surface-900" : ""
              }`}
            >
              <span className="w-5 font-data tabular-nums text-surface-500">{m.place}</span>
              <span className="min-w-0 flex-1 truncate">{name(m.id)}</span>
              <span className="font-data tabular-nums text-surface-900">{m.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
