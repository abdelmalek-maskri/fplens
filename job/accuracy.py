"""Score the last finished gameweek against what the models predicted for it.

Runs after the snapshot in the daily job. Reads the prediction log, finds the
newest finished gameweek that has a forecast made before its deadline, fetches
the actual points, and writes app/public/accuracy.json for the Accuracy page.

Run with ``python -m job.accuracy``.
"""

import json
import math
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import requests

from job.fetch_live_data import FPL_BASE_URL, current_season, get_bootstrap_data
from job.models import DEFAULT_MODEL_ID

# ---------------------------------------------------------------------------
# OUT and HISTORY sit outside app/public/data on purpose: the snapshot replaces
# that whole directory every run, so anything else written there is wiped the
# next morning. OUT holds one gameweek in full and is overwritten weekly, so
# HISTORY keeps the season's record at ~700 bytes a gameweek, 26 KB a season.
LOG = Path("data/predictions_log.csv")
XI_LOG = Path("data/xi_log.csv")
OUT = Path("app/public/accuracy.json")
HISTORY = Path("app/public/accuracy_history.json")
POSITIONS = {1: "GK", 2: "DEF", 3: "MID", 4: "FWD"}
# ---------------------------------------------------------------------------


def fetch_actuals(gw: int) -> dict:
    """Per-player stats for a finished gameweek, keyed by element ID."""
    response = requests.get(f"{FPL_BASE_URL}/event/{gw}/live/", timeout=30)
    response.raise_for_status()
    return {p["id"]: p["stats"] for p in response.json()["elements"]}


def fetch_fixtures() -> list[dict]:
    """Every fixture of the season, with kickoff times and any scores so far.

    Empty when FPL cannot be reached: what is built from it is labels and a
    match list, and a failure here should not stop the scoring it sits beside.
    """
    try:
        response = requests.get(f"{FPL_BASE_URL}/fixtures/", timeout=30)
        response.raise_for_status()
        fixtures = response.json()
        if not isinstance(fixtures, list):
            raise TypeError(f"expected a list of fixtures, got {type(fixtures).__name__}")
        # Checked here, inside the fallback: a stray null in the list would
        # otherwise fail later in calendar_of and stop the scoring itself.
        if not all(isinstance(f, dict) for f in fixtures):
            raise TypeError("fixture list holds entries that are not fixtures")
    except (requests.RequestException, ValueError, TypeError) as err:
        print(f"Could not fetch fixtures, keeping the last published dates and matches: {err}")
        return []
    return fixtures


def _last_published(path: Path, season: str) -> dict:
    """The calendar, matches and their timestamp from the file this run replaces.

    Used when the fixtures fetch fails, so one bad request does not wipe dates
    and scores that were right yesterday. They travel together: the timestamp
    says how old the scores are, and keeping the scores without it would
    present them as fresh. Empty for a new season or a missing or unreadable
    file.
    """
    try:
        last = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}
    if not isinstance(last, dict) or last.get("season") != season:
        return {}
    return {k: last[k] for k in ("calendar", "matches", "updated_at") if k in last}


def calendar_of(fixtures: list[dict]) -> dict[str, dict]:
    """First and last kickoff of every gameweek, keyed by gameweek number.

    Lets the page date the scored gameweek and the ones played since but not
    scored yet. Keys are strings because that is what they become in JSON.
    """
    spans: dict[str, list[str]] = {}
    # A postponed fixture has no event and no kickoff until it is rearranged.
    for f in fixtures:
        if f.get("event") and f.get("kickoff_time"):
            spans.setdefault(str(f["event"]), []).append(f["kickoff_time"])
    return {gw: {"from": min(k), "to": max(k)} for gw, k in sorted(spans.items(), key=lambda kv: int(kv[0]))}


def _goals_and_assists(fixture: dict, names: dict[int, str]) -> dict[str, dict[str, list[dict]]]:
    """Who scored and who assisted for each side of a fixture.

    Keyed "goals" and "assists", each keyed "h" and "a". FPL files an own goal
    under the side of the player who scored it, so it is moved to the other
    side here: it counts for the team it was scored against, which is how the
    score itself reads. FPL gives no minutes and does not pair an assist with
    its goal, so both are counts per player rather than a timeline.
    """
    out: dict[str, dict[str, list[dict]]] = {"goals": {"h": [], "a": []}, "assists": {"h": [], "a": []}}
    stats = fixture.get("stats")
    if not isinstance(stats, list):
        return out
    for stat in stats:
        if not isinstance(stat, dict):
            continue
        kind = stat.get("identifier")
        if kind not in ("goals_scored", "own_goals", "assists"):
            continue
        own_goal = kind == "own_goals"
        for side, credited in (("h", "a"), ("a", "h")) if own_goal else (("h", "h"), ("a", "a")):
            for entry in stat.get(side) or []:
                if not isinstance(entry, dict) or not entry.get("value"):
                    continue
                name = names.get(entry.get("element"), "Unknown")
                if kind == "assists":
                    out["assists"][credited].append({"name": name, "assists": entry["value"]})
                else:
                    out["goals"][credited].append({"name": name, "goals": entry["value"], "own_goal": own_goal})
    return out


def matches_of(
    fixtures: list[dict],
    gameweeks: list[int],
    teams: dict[int, str],
    names: dict[int, str] | None = None,
) -> dict[str, list[dict]]:
    """The matches of each given gameweek, with the score where one exists.

    Only the gameweeks after the scored one, which the page describes as
    played or being played and lets a reader open. A score is null until
    the match has started, so the page can tell "not played" from "0-0".
    Scorers and assists come with it, empty until someone scores.
    """
    names = names or {}
    wanted = {str(gw) for gw in gameweeks}
    out: dict[str, list[dict]] = {gw: [] for gw in sorted(wanted, key=int)}
    for f in fixtures:
        gw = str(f.get("event"))
        if gw not in wanted:
            continue
        started = bool(f.get("started"))
        events = _goals_and_assists(f, names) if started else _goals_and_assists({}, names)
        out[gw].append(
            {
                "home": teams.get(f.get("team_h"), ""),
                "away": teams.get(f.get("team_a"), ""),
                "kickoff": f.get("kickoff_time"),
                "home_score": f.get("team_h_score") if started else None,
                "away_score": f.get("team_a_score") if started else None,
                "home_scorers": events["goals"]["h"],
                "away_scorers": events["goals"]["a"],
                "home_assists": events["assists"]["h"],
                "away_assists": events["assists"]["a"],
                # finished waits for FPL to confirm bonus, often a day later;
                # finished_provisional is the final whistle, which is what a
                # reader means by "played".
                "finished": bool(f.get("finished") or f.get("finished_provisional")),
            }
        )
    for matches in out.values():
        matches.sort(key=lambda m: (m["kickoff"] or "~", m["home"]))
    return out


def _before_deadline(log: pd.DataFrame, season: str, gw: int, deadline: str) -> pd.DataFrame:
    """Rows for this season's gameweek that were logged before its deadline.

    Gameweek numbers repeat every season, so filtering on the number alone would
    let last season's GW5 score this season's. Rows with no timestamp cannot
    prove they were made in time, so they are excluded rather than trusted.
    """
    rows = log[(log.season == season) & (log.gameweek == gw)].copy()
    rows["ts"] = pd.to_datetime(rows.generated_at, utc=True, errors="coerce")
    return rows[rows.ts < pd.Timestamp(deadline)]


def pre_deadline_forecasts(log: pd.DataFrame, season: str, gw: int, deadline: str) -> dict:
    """The latest run per model that was logged before the deadline."""
    rows = _before_deadline(log, season, gw, deadline)
    return {model: g[g.ts == g.ts.max()] for model, g in rows.groupby("model")}


def pre_deadline_xi(
    log: pd.DataFrame, season: str, gw: int, deadline: str, default_model: str
) -> dict[str, pd.DataFrame]:
    """The last XI each model logged before the deadline, keyed by model id.

    Rows written before the log carried a model column came from the default
    model, so they are read as that rather than discarded.
    """
    rows = _before_deadline(log, season, gw, deadline)
    if rows.empty:
        return {}
    if "model" not in rows.columns:
        rows = rows.assign(model=default_model)
    rows = rows.assign(model=rows["model"].fillna(default_model))
    return {model: group[group.ts == group.ts.max()] for model, group in rows.groupby("model")}


def score_xi(xi: pd.DataFrame, actuals: dict, players: dict, event: dict) -> dict:
    """What a manager fielding this XI would have scored, next to the field.

    The captain counts double. If the captain did not play, FPL passes the
    armband to the vice, and if neither played nobody is doubled.
    """

    def played(eid):
        stats = actuals.get(eid)
        return bool(stats and stats["minutes"] > 0)

    captain = int(xi[xi.role == "captain"].element.iloc[0])
    vice = int(xi[xi.role == "vice"].element.iloc[0])
    armband = captain if played(captain) else vice if played(vice) else None

    rows = []
    for r in xi.itertuples():
        eid = int(r.element)
        stats = actuals.get(eid)
        info = players.get(eid, {})
        rows.append(
            {
                "element": eid,
                "name": info.get("web_name", str(eid)),
                "team": info.get("team_short", ""),
                "position": POSITIONS.get(info.get("element_type")),
                "actual": stats["total_points"] if stats else None,
                "captain": eid == armband,
            }
        )
    rows.sort(key=lambda p: (not p["captain"], -(p["actual"] or 0)))

    return {
        "points": sum((p["actual"] or 0) * (2 if p["captain"] else 1) for p in rows),
        "average_manager": event.get("average_entry_score"),
        "highest": event.get("highest_score"),
        "players": rows,
    }


def score(forecast: pd.DataFrame, actuals: dict, players: dict) -> dict:
    """Compare a gameweek's predictions against what players actually scored."""
    rows = []
    for r in forecast.itertuples():
        eid = int(r.element)
        stats = actuals.get(eid)
        info = players.get(eid, {})
        rows.append(
            {
                "element": eid,
                "name": info.get("web_name", str(eid)),
                "team": info.get("team_short", ""),
                "position": POSITIONS.get(info.get("element_type")),
                "predicted": round(float(r.predicted_points), 2),
                # A player missing from the live feed is unknown, not zero
                "actual": stats["total_points"] if stats else None,
                "minutes": stats["minutes"] if stats else None,
            }
        )
    rows.sort(key=lambda p: -p["predicted"])

    scored = pd.DataFrame([p for p in rows if p["actual"] is not None])
    # Spearman leads because MAE rewards predicting low on a target that is 60% zeros
    rho = scored.actual.corr(scored.predicted, method="spearman") if len(scored) > 1 else math.nan
    return {
        "spearman": None if math.isnan(rho) else round(float(rho), 3),
        "mae": round(float((scored.actual - scored.predicted).abs().mean()), 3) if len(scored) else None,
        "count": int(len(scored)),
        "players": rows,
    }


def summarise(result: dict) -> dict:
    """The few numbers a season chart needs, without the per-player detail.

    Each model carries its own XI total, because the season chart lets a reader
    switch models and a single shared total would not move. It is absent for
    gameweeks scored before per-model XI logging, where only the default model
    has an eleven on record.
    """

    def per_model(scored: dict) -> dict:
        row = {k: scored[k] for k in ("spearman", "mae", "count")}
        xi = scored.get("xi")
        if xi:
            row["points"] = xi["points"]
        return row

    return {
        "gameweek": result["gameweek"],
        "deadline": result["deadline"],
        "final": result["final"],
        "models": {m: per_model(v) for m, v in result["models"].items()},
        "xi": ({k: result["xi"][k] for k in ("points", "average_manager")} if result["xi"] else None),
    }


def update_history(result: dict, path: Path = HISTORY) -> dict:
    """Add this gameweek to the season's record, replacing any earlier entry.

    The job runs daily, so the same gameweek is scored many times: first
    provisionally, then again once FPL settles the bonus points. Each run
    replaces its own entry rather than appending a duplicate.
    """
    try:
        history = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        history = {}

    # Gameweek numbers repeat every year, so a new season starts a new record.
    weeks = history.get("gameweeks", []) if history.get("season") == result["season"] else []
    weeks = [w for w in weeks if w["gameweek"] != result["gameweek"]]
    weeks.append(summarise(result))
    weeks.sort(key=lambda w: w["gameweek"])

    out = {"season": result["season"], "gameweeks": weeks}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    return out


def build(
    log_path: Path = LOG,
    xi_log_path: Path = XI_LOG,
    out_path: Path = OUT,
    history_path: Path = HISTORY,
) -> dict | None:
    """Build the accuracy file the site reads, for one scored gameweek."""
    if not log_path.exists():
        print(f"No prediction log at {log_path}; nothing to score yet")
        return None

    bootstrap = get_bootstrap_data()
    log = pd.read_csv(log_path)
    # The XI log arrived later than the prediction log, so it may not exist yet
    xi_log = pd.read_csv(xi_log_path) if xi_log_path.exists() else None
    # .get because a caller can hand in a trimmed bootstrap; an absent club
    # means a neutral kit on the pitch, not a failed run.
    teams = {t["id"]: t["short_name"] for t in bootstrap.get("teams", [])}
    players = {p["id"]: dict(p, team_short=teams.get(p.get("team"), "")) for p in bootstrap["elements"]}
    season = current_season(bootstrap["events"])

    for event in reversed(bootstrap["events"]):
        if not event["finished"]:
            continue
        forecasts = pre_deadline_forecasts(log, season, event["id"], event["deadline_time"])
        if forecasts:
            break
    else:
        print(f"No finished {season} gameweek has a pre-deadline forecast yet")
        return None

    actuals = fetch_actuals(event["id"])
    # Gameweeks after this one that have kicked off: the page says they are
    # played or being played, and a reader can open their matches.
    since = [
        e["id"] for e in bootstrap["events"] if e["id"] > event["id"] and (e.get("finished") or e.get("is_current"))
    ]
    fixtures = fetch_fixtures()
    if fixtures:
        fixture_info = {
            "calendar": calendar_of(fixtures),
            "matches": matches_of(fixtures, since, teams, {pid: p.get("web_name", "") for pid, p in players.items()}),
            # Scores are as fresh as this run, and the page says so.
            "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
    else:
        fixture_info = {"calendar": {}, "matches": {}, "updated_at": None} | _last_published(out_path, season)
    xis = (
        pre_deadline_xi(xi_log, season, event["id"], event["deadline_time"], DEFAULT_MODEL_ID)
        if xi_log is not None
        else {}
    )
    scored_xis = {m: score_xi(x, actuals, players, event) for m, x in xis.items()}

    models = {}
    for model, f in forecasts.items():
        entry = score(f, actuals, players)
        # None where this model has no XI logged for the gameweek, which is the
        # case for every model but the default before per-model logging began.
        entry["xi"] = scored_xis.get(model)
        models[model] = entry

    result = {
        "season": season,
        "gameweek": event["id"],
        "deadline": event["deadline_time"],
        "played": fixture_info["calendar"].get(str(event["id"])),
        **fixture_info,
        # data_checked is FPL's sign-off; before it, bonus points can still move
        "final": bool(event["data_checked"]),
        "models": models,
        # Kept alongside the per-model copies so anything reading the old shape
        # still finds the recommended team.
        "xi": scored_xis.get(DEFAULT_MODEL_ID),
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    history = update_history(result, history_path)
    print(
        f"{season} GW{event['id']}: scored {len(forecasts)} models, final={result['final']}, "
        f"{len(history['gameweeks'])} gameweek(s) on record"
    )
    return result


if __name__ == "__main__":
    build()
