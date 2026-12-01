import { POSITION_COLORS } from "../../lib/constants";
import TeamBadge from "../../components/badges/TeamBadge";

// Wide enough for the headers at their current size. "Opponent" wrapped in the
// 4rem column the shorter "Next" used to fit in.
//
// The five fixed columns and their gaps come to 29.25rem before the name gets
// anything, which is wider than a phone. The name column therefore has a floor
// rather than a bare 1fr, and the page puts the whole table in a scroll
// container at ROW_MIN_WIDTH, so a narrow screen scrolls the table instead of
// the page. Header and rows share this definition, so they cannot drift apart.
export const ROW_COLS =
  "grid grid-cols-[minmax(9rem,1fr)_6rem_5rem_6rem_6rem_2.5rem] items-center gap-3";

// 9rem of name plus 29.25rem of fixed columns and gaps.
export const ROW_MIN_WIDTH = "min-w-[38.25rem]";

function WatchedPlayerRow({ p, onNavigate, onRemove }) {
  return (
    <div className={`${ROW_COLS} py-3 border-t border-surface-200/60`}>
      <div className="flex items-center gap-3 min-w-0">
        <TeamBadge team={p.team_name} />
        <div className="min-w-0">
          <button
            onClick={() => onNavigate(`/player/${p.element}`)}
            className="text-base font-semibold text-surface-900 hover:text-brand-700 transition-colors"
          >
            {p.web_name}
          </button>
          <p className="text-xs text-surface-500">
            <span className={POSITION_COLORS[p.position]}>{p.position}</span> · £
            {p.value.toFixed(1)}m
          </p>
          {p.news && <p className="text-xs text-warning-400 truncate">{p.news}</p>}
        </div>
      </div>

      <div className="text-right">
        <p className="text-base font-bold text-brand-700 font-data tabular-nums">
          {p.predicted_points.toFixed(1)}
        </p>
      </div>

      <p className="text-right text-base text-surface-800 font-data tabular-nums">
        {p.form.toFixed(1)}
      </p>

      <p className="text-right text-base text-surface-800">{p.opponent_name}</p>

      <p className="text-right text-base text-surface-600 font-data tabular-nums">
        {p.selected_by_percent.toFixed(1)}%
      </p>

      <button
        onClick={onRemove}
        aria-label={`Remove ${p.web_name} from watchlist`}
        className="justify-self-end text-surface-400 hover:text-danger-400 transition-colors p-1"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}

export default WatchedPlayerRow;
