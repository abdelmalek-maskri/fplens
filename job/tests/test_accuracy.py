"""Tests for the gameweek accuracy scorer.

The two things that make a live score honest are picking only forecasts made
before the deadline, and never turning a missing player into a zero. Both are
covered here. Network is patched out.
"""

import json
from unittest.mock import patch

import pandas as pd

from job import accuracy

# ---------------------------------------------------------------------------
DEADLINE = "2026-09-18T17:30:00Z"
SEASON = "2026-27"
# ---------------------------------------------------------------------------


def _log():
    rows = [
        # (generated_at, element, predicted) — all gameweek 5, model config_d
        (None, 1, 99.0),  # no timestamp: cannot prove pre-deadline
        ("2026-09-17T10:00:00Z", 1, 3.0),  # older run
        ("2026-09-18T10:00:00Z", 1, 5.0),  # latest pre-deadline run
        ("2026-09-18T10:00:00Z", 2, 1.0),
        ("2026-09-18T10:00:00Z", 3, 2.0),
        ("2026-09-18T17:30:00Z", 1, 77.0),  # exactly at deadline: excluded
        ("2026-09-19T10:00:00Z", 1, 88.0),  # after
    ]
    return pd.DataFrame(
        [
            {
                "season": SEASON,
                "gameweek": 5,
                "model": "config_d",
                "element": e,
                "predicted_points": p,
                "generated_at": ts,
            }
            for ts, e, p in rows
        ]
    )


def test_picks_latest_pre_deadline_run_only():
    forecasts = accuracy.pre_deadline_forecasts(_log(), SEASON, 5, DEADLINE)
    chosen = forecasts["config_d"]
    assert sorted(chosen.element) == [1, 2, 3]
    assert chosen.set_index("element").predicted_points[1] == 5.0


def test_score_keeps_missing_as_none_and_ranks_by_spearman():
    forecast = accuracy.pre_deadline_forecasts(_log(), SEASON, 5, DEADLINE)["config_d"]
    actuals = {1: {"total_points": 8, "minutes": 90}, 2: {"total_points": 0, "minutes": 0}}
    players = {1: {"web_name": "Haaland", "element_type": 4, "team_short": "MCI"}}

    out = accuracy.score(forecast, actuals, players)
    by_id = {p["element"]: p for p in out["players"]}

    assert by_id[1] == {
        "element": 1,
        "name": "Haaland",
        # Carried so the accuracy page can draw the right kit on its pitch.
        "team": "MCI",
        "position": "FWD",
        "predicted": 5.0,
        "actual": 8,
        "minutes": 90,
    }
    assert by_id[3]["actual"] is None and by_id[3]["minutes"] is None
    assert out["count"] == 2
    assert out["mae"] == 2.0  # (|8-5| + |0-1|) / 2
    assert out["spearman"] == 1.0  # predicted 5 > 1 and actual 8 > 0 agree on order


def _xi_log():
    rows = [(1, "captain"), (2, "vice"), (3, "starter")]
    return pd.DataFrame(
        [
            {"season": SEASON, "gameweek": 5, "generated_at": "2026-09-18T10:00:00Z", "element": e, "role": r}
            for e, r in rows
        ]
    )


def test_xi_doubles_the_captain():
    actuals = {
        1: {"total_points": 8, "minutes": 90},
        2: {"total_points": 3, "minutes": 90},
        3: {"total_points": 1, "minutes": 5},
    }
    out = accuracy.score_xi(_xi_log(), actuals, {}, {"average_entry_score": 48, "highest_score": 126})
    assert out["points"] == 8 * 2 + 3 + 1
    assert out["average_manager"] == 48
    assert [p["captain"] for p in out["players"]] == [True, False, False]


def test_xi_armband_passes_to_vice_when_captain_does_not_play():
    actuals = {
        1: {"total_points": 0, "minutes": 0},
        2: {"total_points": 3, "minutes": 90},
        3: {"total_points": 1, "minutes": 5},
    }
    out = accuracy.score_xi(_xi_log(), actuals, {}, {})
    assert out["points"] == 0 + 3 * 2 + 1
    assert {p["element"]: p["captain"] for p in out["players"]} == {1: False, 2: True, 3: False}


def test_xi_nobody_doubled_when_neither_plays():
    actuals = {
        1: {"total_points": 0, "minutes": 0},
        2: {"total_points": 0, "minutes": 0},
        3: {"total_points": 5, "minutes": 90},
    }
    out = accuracy.score_xi(_xi_log(), actuals, {}, {})
    assert out["points"] == 5
    assert not any(p["captain"] for p in out["players"])


def test_xi_missing_player_counts_zero_but_stays_null():
    actuals = {1: {"total_points": 4, "minutes": 90}}
    out = accuracy.score_xi(_xi_log(), actuals, {}, {})
    assert out["points"] == 8
    assert {p["element"]: p["actual"] for p in out["players"]} == {1: 4, 2: None, 3: None}


def test_pre_deadline_xi_is_empty_without_a_timely_run():
    late = _xi_log().assign(generated_at="2026-09-19T10:00:00Z")
    assert accuracy.pre_deadline_xi(late, SEASON, 5, DEADLINE, "config_d") == {}
    assert accuracy.pre_deadline_xi(_xi_log(), SEASON, 5, DEADLINE, "config_d") != {}


def test_rows_logged_before_the_model_column_count_as_the_default():
    """The XI log gained a model column after it had already been running."""
    legacy = _xi_log()
    assert "model" not in legacy.columns

    out = accuracy.pre_deadline_xi(legacy, SEASON, 5, DEADLINE, "config_d")
    assert list(out) == ["config_d"]


def test_each_model_gets_its_own_xi():
    mine = _xi_log().assign(model="config_d")
    theirs = _xi_log().assign(model="baseline", element=[7, 8, 9])
    out = accuracy.pre_deadline_xi(pd.concat([mine, theirs]), SEASON, 5, DEADLINE, "config_d")

    assert sorted(out) == ["baseline", "config_d"]
    assert sorted(out["baseline"].element) == [7, 8, 9]


def test_build_skips_finished_weeks_without_forecasts(tmp_path):
    log_path, out_path = tmp_path / "log.csv", tmp_path / "accuracy.json"
    _log().to_csv(log_path, index=False)

    bootstrap = {
        "elements": [],
        "teams": [{"id": 1, "short_name": "ARS"}, {"id": 2, "short_name": "CHE"}],
        "events": [
            {"id": 1, "deadline_time": "2026-08-14T17:30:00Z", "finished": True, "data_checked": True},
            {"id": 5, "deadline_time": DEADLINE, "finished": True, "data_checked": False},
            {
                "id": 6,
                "deadline_time": "2026-10-10T10:00:00Z",
                "finished": False,
                "data_checked": False,
                "is_current": True,
            },
            {"id": 7, "deadline_time": "2026-10-17T10:00:00Z", "finished": False, "data_checked": False},
        ],
    }
    live = {1: {"total_points": 8, "minutes": 90}}
    fixtures = [
        {"event": 5, "kickoff_time": "2026-09-19T11:30:00Z", "team_h": 1, "team_a": 2},
        {"event": 5, "kickoff_time": "2026-09-21T19:00:00Z", "team_h": 2, "team_a": 1},
        {
            "event": 6,
            "kickoff_time": "2026-10-10T11:30:00Z",
            "team_h": 1,
            "team_a": 2,
            "started": True,
            "finished": True,
            "team_h_score": 2,
            "team_a_score": 1,
        },
        {"event": 7, "kickoff_time": "2026-10-17T11:30:00Z", "team_h": 2, "team_a": 1},
    ]

    with (
        patch("job.accuracy.get_bootstrap_data", return_value=bootstrap),
        patch("job.accuracy.fetch_actuals", return_value=live) as fetch,
        patch("job.accuracy.fetch_fixtures", return_value=fixtures),
    ):
        accuracy.build(log_path, tmp_path / "no_xi.csv", out_path, tmp_path / "history.json")

    fetch.assert_called_once_with(5)
    written = json.loads(out_path.read_text())
    assert written["gameweek"] == 5
    assert written["played"] == {"from": "2026-09-19T11:30:00Z", "to": "2026-09-21T19:00:00Z"}
    # Later gameweeks too, so the page can date the ones not scored yet.
    assert set(written["calendar"]) == {"5", "6", "7"}
    # Matches only for the gameweek in play since: not the scored one, and
    # not the one whose deadline has not come.
    assert written["matches"] == {
        "6": [
            {
                "home": "ARS",
                "away": "CHE",
                "kickoff": "2026-10-10T11:30:00Z",
                "home_score": 2,
                "away_score": 1,
                "home_scorers": [],
                "away_scorers": [],
                "home_assists": [],
                "away_assists": [],
                "finished": True,
            }
        ]
    }
    assert written["updated_at"]
    assert written["final"] is False
    assert written["models"]["config_d"]["count"] == 1
    assert written["xi"] is None  # no XI log yet is a valid state

    # Every path build writes to has to be redirectable. Until history was a
    # parameter it kept its module default, so running the suite overwrote the
    # season's real record with this fixture.
    assert (tmp_path / "history.json").exists()


class _Response:
    def __init__(self, body):
        self.body = body

    def raise_for_status(self):
        pass

    def json(self):
        return self.body


def test_calendar_spans_first_to_last_kickoff_per_gameweek():
    fixtures = [
        {"event": 5, "kickoff_time": "2026-09-21T19:00:00Z"},
        {"event": 5, "kickoff_time": "2026-09-19T11:30:00Z"},
        {"event": 6, "kickoff_time": "2026-09-27T14:00:00Z"},
        {"event": None, "kickoff_time": None},  # postponed, not rearranged yet
        {"event": 5, "kickoff_time": "2026-09-20T14:00:00Z"},
    ]
    assert accuracy.calendar_of(fixtures) == {
        "5": {"from": "2026-09-19T11:30:00Z", "to": "2026-09-21T19:00:00Z"},
        "6": {"from": "2026-09-27T14:00:00Z", "to": "2026-09-27T14:00:00Z"},
    }


def test_matches_hide_the_score_until_kickoff():
    # FPL can report a score of zero before a match starts, so the page could
    # not tell "not played yet" from a real 0-0 without this.
    fixtures = [
        {
            "event": 6,
            "kickoff_time": "2026-10-11T14:00:00Z",
            "team_h": 2,
            "team_a": 1,
            "started": False,
            "team_h_score": 0,
            "team_a_score": 0,
        },
        {
            "event": 6,
            "kickoff_time": "2026-10-10T11:30:00Z",
            "team_h": 1,
            "team_a": 2,
            "started": True,
            "finished": False,
            "team_h_score": 0,
            "team_a_score": 0,
        },
    ]
    matches = accuracy.matches_of(fixtures, [6], {1: "ARS", 2: "CHE"})["6"]
    assert [m["home"] for m in matches] == ["ARS", "CHE"]  # in kickoff order
    assert (matches[0]["home_score"], matches[0]["away_score"]) == (0, 0)
    assert (matches[1]["home_score"], matches[1]["away_score"]) == (None, None)
    assert matches[0]["finished"] is False


def test_a_match_counts_as_played_at_the_final_whistle():
    # FPL leaves finished False until bonus is confirmed, often the next day,
    # so a result from Saturday read as still in progress on Sunday.
    fixtures = [
        {
            "event": 6,
            "kickoff_time": "2026-10-10T11:30:00Z",
            "team_h": 1,
            "team_a": 2,
            "started": True,
            "finished": False,
            "finished_provisional": True,
            "team_h_score": 1,
            "team_a_score": 4,
        }
    ]
    assert accuracy.matches_of(fixtures, [6], {1: "BRE", 2: "NEW"})["6"][0]["finished"] is True


def test_scorers_credit_own_goals_to_the_other_side():
    # FPL files an own goal under the scorer's own side; read as is, a 2-1
    # would list two home scorers for a home side that scored one.
    fixtures = [
        {
            "event": 6,
            "kickoff_time": "2026-10-10T11:30:00Z",
            "team_h": 1,
            "team_a": 2,
            "started": True,
            "team_h_score": 3,
            "team_a_score": 1,
            "stats": [
                {"identifier": "goals_scored", "h": [{"element": 10, "value": 2}], "a": [{"element": 20, "value": 1}]},
                {"identifier": "own_goals", "h": [], "a": [{"element": 21, "value": 1}]},
                {"identifier": "assists", "h": [{"element": 11, "value": 1}], "a": []},
            ],
        }
    ]
    names = {10: "Saka", 11: "Ødegaard", 20: "Palmer", 21: "Colwill"}
    match = accuracy.matches_of(fixtures, [6], {1: "ARS", 2: "CHE"}, names)["6"][0]
    assert match["home_scorers"] == [
        {"name": "Saka", "goals": 2, "own_goal": False},
        {"name": "Colwill", "goals": 1, "own_goal": True},
    ]
    assert match["away_scorers"] == [{"name": "Palmer", "goals": 1, "own_goal": False}]
    # Assists stay with the assister's own side; FPL does not say which goal.
    assert match["home_assists"] == [{"name": "Ødegaard", "assists": 1}]
    assert match["away_assists"] == []


def test_scorers_are_empty_before_kickoff_or_without_stats():
    fixtures = [
        {"event": 6, "kickoff_time": None, "team_h": 1, "team_a": 2, "started": False, "stats": None},
        {"event": 6, "kickoff_time": None, "team_h": 2, "team_a": 1, "started": True, "stats": "bad"},
    ]
    for match in accuracy.matches_of(fixtures, [6], {1: "ARS", 2: "CHE"})["6"]:
        assert (match["home_scorers"], match["away_scorers"]) == ([], [])
        assert (match["home_assists"], match["away_assists"]) == ([], [])


def test_fixtures_are_empty_when_fpl_is_unreachable():
    # Labels and a match list are not worth failing the scoring for.
    with patch("job.accuracy.requests.get", side_effect=accuracy.requests.ConnectionError("down")):
        assert accuracy.fetch_fixtures() == []


def test_fixtures_with_a_stray_null_fall_back_instead_of_failing():
    # [None] passed the list check, then failed in calendar_of, outside any
    # fallback, and stopped the scoring before anything was written.
    with patch("job.accuracy.requests.get", return_value=_Response([None])):
        assert accuracy.fetch_fixtures() == []


def _run_build(tmp_path, fixtures, season_out=None):
    log_path, out_path = tmp_path / "log.csv", tmp_path / "accuracy.json"
    _log().to_csv(log_path, index=False)
    bootstrap = {
        "elements": [],
        "teams": [{"id": 1, "short_name": "ARS"}, {"id": 2, "short_name": "CHE"}],
        "events": [
            {"id": 5, "deadline_time": DEADLINE, "finished": True, "data_checked": True},
            {"id": 6, "deadline_time": "2026-10-10T10:00:00Z", "finished": False, "is_current": True},
        ],
    }
    with (
        patch("job.accuracy.get_bootstrap_data", return_value=bootstrap),
        patch("job.accuracy.fetch_actuals", return_value={1: {"total_points": 8, "minutes": 90}}),
        patch("job.accuracy.fetch_fixtures", return_value=fixtures),
    ):
        accuracy.build(log_path, tmp_path / "no_xi.csv", out_path, tmp_path / "history.json")
    return json.loads(out_path.read_text())


GW6 = [
    {
        "event": 6,
        "kickoff_time": "2026-10-10T11:30:00Z",
        "team_h": 1,
        "team_a": 2,
        "started": True,
        "finished_provisional": True,
        "team_h_score": 2,
        "team_a_score": 1,
    }
]


def test_a_failed_fixtures_fetch_keeps_what_was_published(tmp_path):
    before = _run_build(tmp_path, GW6)
    after = _run_build(tmp_path, [])
    # Yesterday's scores stay, with yesterday's timestamp, so the page does
    # not present them as fresh.
    for key in ("calendar", "matches", "updated_at"):
        assert after[key] == before[key]
    assert after["played"] is None  # gameweek 5 had no fixture in GW6
    assert after["matches"]["6"][0]["home_score"] == 2


def test_a_failed_fetch_with_nothing_published_leaves_them_empty(tmp_path):
    written = _run_build(tmp_path, [])
    assert written["calendar"] == {}
    assert written["matches"] == {}
    assert written["updated_at"] is None


def test_last_seasons_matches_are_not_carried_into_this_one(tmp_path):
    (tmp_path / "accuracy.json").write_text(
        json.dumps({"season": "2025-26", "matches": {"6": [{"home": "OLD"}]}, "calendar": {"6": {}}})
    )
    written = _run_build(tmp_path, [])
    assert written["matches"] == {}


def test_fixtures_are_empty_when_fpl_answers_with_something_else():
    with patch("job.accuracy.requests.get", return_value=_Response({"detail": "Not found"})):
        assert accuracy.fetch_fixtures() == []


def test_build_writes_nothing_when_no_week_is_scorable(tmp_path):
    out_path = tmp_path / "accuracy.json"
    bootstrap = {"elements": [], "events": [{"id": 5, "deadline_time": DEADLINE, "finished": False}]}
    log_path = tmp_path / "log.csv"
    _log().to_csv(log_path, index=False)

    history_path = tmp_path / "history.json"
    with patch("job.accuracy.get_bootstrap_data", return_value=bootstrap):
        assert accuracy.build(log_path, tmp_path / "no_xi.csv", out_path, history_path) is None
    assert not out_path.exists()
    assert not history_path.exists()


def test_last_seasons_gameweek_five_is_not_scored_as_this_one():
    """Gameweek numbers repeat, so the season has to be part of the filter."""
    old = _log().assign(season="2025-26", predicted_points=99.0)
    forecasts = accuracy.pre_deadline_forecasts(pd.concat([old, _log()]), SEASON, 5, DEADLINE)
    assert (forecasts["config_d"].predicted_points != 99.0).all()

    old_xi = _xi_log().assign(season="2025-26")
    assert accuracy.pre_deadline_xi(old_xi, SEASON, 5, DEADLINE, "config_d") == {}


def _result(gw, final=True, spearman=0.7, points=40):
    return {
        "season": SEASON,
        "gameweek": gw,
        "deadline": DEADLINE,
        "final": final,
        "models": {"config_d": {"spearman": spearman, "mae": 1.2, "count": 600, "players": [1, 2]}},
        "xi": {"points": points, "average_manager": 48, "highest": 126, "players": [1, 2]},
    }


def test_history_keeps_one_entry_per_gameweek(tmp_path):
    """The job runs daily, so the same gameweek is scored again and again."""
    path = tmp_path / "history.json"
    accuracy.update_history(_result(5), path)
    accuracy.update_history(_result(5), path)
    out = accuracy.update_history(_result(6), path)

    assert [w["gameweek"] for w in out["gameweeks"]] == [5, 6]


def test_a_provisional_score_is_replaced_by_the_final_one(tmp_path):
    """Bonus points move until FPL signs off, so a later run must win."""
    path = tmp_path / "history.json"
    accuracy.update_history(_result(5, final=False, points=40), path)
    out = accuracy.update_history(_result(5, final=True, points=43), path)

    assert len(out["gameweeks"]) == 1
    assert out["gameweeks"][0]["final"] is True
    assert out["gameweeks"][0]["xi"]["points"] == 43


def test_a_new_season_starts_a_fresh_record(tmp_path):
    """Gameweek numbers repeat every year."""
    path = tmp_path / "history.json"
    accuracy.update_history(_result(5), path)

    next_year = _result(5) | {"season": "2027-28"}
    out = accuracy.update_history(next_year, path)

    assert out["season"] == "2027-28"
    assert len(out["gameweeks"]) == 1


def test_history_drops_the_per_player_detail(tmp_path):
    """595 KB a gameweek is the full file; the record has to stay small."""
    path = tmp_path / "history.json"
    out = accuracy.update_history(_result(5), path)
    week = out["gameweeks"][0]

    assert "players" not in week["models"]["config_d"]
    assert "players" not in week["xi"]
    assert path.stat().st_size < 1024


def test_xi_rows_carry_the_club_for_the_pitch():
    """The accuracy page draws a kit per player, which needs the club's short name.

    Absent, every shirt renders in a neutral colour, which is what happened
    before this was added.
    """
    actuals = {1: {"total_points": 8, "minutes": 90}}
    players = {1: {"web_name": "Haaland", "element_type": 4, "team_short": "MCI"}}

    out = accuracy.score_xi(_xi_log(), actuals, players, {})
    assert out["players"][0]["team"] == "MCI"


def test_a_player_with_no_club_still_scores():
    """A trimmed bootstrap leaves the club blank rather than failing the run."""
    actuals = {1: {"total_points": 8, "minutes": 90}}
    out = accuracy.score_xi(_xi_log(), actuals, {}, {})
    assert out["players"][0]["team"] == ""


def test_history_records_each_model_s_own_xi_total(tmp_path):
    """The season chart lets a reader switch models, so one shared total would
    not move when they did."""
    path = tmp_path / "history.json"
    result = _result(5)
    result["models"] = {
        "config_d": {"spearman": 0.7, "mae": 1.2, "count": 600, "players": [], "xi": {"points": 57}},
        "baseline": {"spearman": 0.6, "mae": 1.3, "count": 600, "players": [], "xi": {"points": 50}},
    }
    out = accuracy.update_history(result, path)
    models = out["gameweeks"][0]["models"]

    assert models["config_d"]["points"] == 57
    assert models["baseline"]["points"] == 50


def test_a_model_with_no_logged_xi_records_no_total(tmp_path):
    """Gameweeks scored before per-model XI logging have only the default
    model's eleven, and inventing one for the rest would be a lie."""
    path = tmp_path / "history.json"
    result = _result(5)
    result["models"]["config_d"].pop("xi", None)
    out = accuracy.update_history(result, path)

    assert "points" not in out["gameweeks"][0]["models"]["config_d"]
