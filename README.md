# FPLens

Predicts how many points every Fantasy Premier League player will score next gameweek, then turns those predictions into decisions: who to start, who to captain, who to transfer.

**[Live dashboard](https://fplens.abdelmalekmaskri18.workers.dev)**
[![CI](https://github.com/abdelmalek-maskri/fplens/actions/workflows/ci.yml/badge.svg)](https://github.com/abdelmalek-maskri/fplens/actions/workflows/ci.yml)

![Dashboard](docs/screenshots/dashboard.png)

## What it does

* **Predicts** next gameweek points for every available player, each with a confidence range and a breakdown of which inputs pushed the prediction up or down (SHAP values).
* **Builds squads**: an optimiser (integer linear programming) picks the best 15 players within the £100m budget, the position limits and the rule of at most 3 players per club, in under 200ms.
* **Plans transfers** over the next 1 to 3 gameweeks, with a separately trained model for each horizon.

<details>
<summary>Screenshots</summary>

![Optimal XI](docs/screenshots/optimal-xi.png)
![Transfer Planner](docs/screenshots/transfers.png)

</details>

## Scored every week, in public

**[The accuracy page](https://fplens.abdelmalekmaskri18.workers.dev/accuracy)** shows how the predictions did once each gameweek is played: what the model predicted for every player next to what they actually scored, and how the team it picked compares with the average FPL manager.

Only predictions made *before* the deadline count. The daily job writes each run to a timestamped prediction log, kept as a [release asset](https://github.com/abdelmalek-maskri/fplens/releases/tag/data-logs) rather than in the repo, and scoring reads the last run before the deadline. A prediction can't be improved after the fact, and the weeks where the model does badly are shown alongside the good ones.

## Results

The models were trained on 232,000 player-gameweeks from 8 Premier League seasons (2016-17 to 2023-24), then tested on the 2024-25 season, which was held back and never used in training.

**Ten models were trained and compared**: a single LightGBM, a Tweedie variant, one model per position, a two-head hurdle, a CatBoost two-head, a stacked ensemble, and the four stacked configurations in the table below. The failures explained the most. Splitting by position left only 20k goalkeeper rows and 25k forward rows, too few for 116 features. The hurdle model multiplied the chance a player plays by their expected points, which drags every uncertain player toward zero. [Full table](docs/ARCHITECTURE.md#models)

The table below keeps the best architecture fixed and adds one data source at a time, to measure what each contributes.

| Config | Data | Features | Spearman ρ | MAE |
| ------ | ---- | -------- | ---------- | --- |
| A | FPL + Understat | 116 | 0.674 | 1.039 |
| B | + injury records | 148 | 0.685 | 1.032 |
| C | + Guardian news | 123 | 0.675 | 1.037 |
| **D** | **+ both** | **155** | **0.687** | **1.029** |

Spearman ρ measures how well the predicted order of players matches the order they actually scored in: 1 is perfect, 0 is no better than random. MAE is the average gap between predicted and actual points.

Injury data brings most of the gain. News adds little on its own and a little more on top of injuries. Every pairwise difference is significant under a Diebold-Mariano test (p < 0.01), though that test assumes a single time series and this is many players over time, so the intervals are optimistic.

**Ranking quality (ρ) is the headline metric, not MAE.** 60% of player-gameweeks score zero, so a model can lower its MAE just by predicting low for everyone. One model got the best MAE in the project by doing exactly that, and its top pick was a backup goalkeeper. Picking a squad means choosing the top players, so the order is what matters. [Why not MAE](docs/ARCHITECTURE.md#why-not-mae)

## How it works

Four data sources are merged into 155 features per player per gameweek: FPL match stats, Understat expected goals, injury records reconstructed from git history, and Guardian article sentiment. None of these share a common identifier, so linking them needed per-season team maps and a name matcher with three fallback strategies.

The production model is a stack of six deliberately different models: two LightGBMs, XGBoost, Random Forest, Ridge, and a classifier for whether a player plays at all. Their predictions are averaged, weighted by how accurate each one was. CatBoost was tried as a seventh and dropped, because it made the same mistakes as the boosted models already in the stack.

Every rolling feature is computed with a one-gameweek lag, and injury snapshots are shifted forward a gameweek, so no feature uses information that wasn't available when the prediction was made.

A scheduled job runs the models once a day and writes the results as JSON files. The React dashboard reads those files directly. A small FastAPI service handles the only things that depend on who is asking: loading a manager's own squad, and live news.

## Where it runs

Three pieces, each free to host.

| Piece | Runs on | What it does |
| ----- | ------- | ------------ |
| Dashboard | Cloudflare Workers | Static files on a CDN. No server |
| API | Render | Two endpoints. Boots in about a second, loads no model |
| Snapshot job | GitHub Actions | Runs daily at 06:30 UTC, rebuilds the predictions, commits them |

The job commits new JSON to `main`, which redeploys the dashboard, so the site updates itself once a day. The dashboard loads instantly because it is static files. **My Team** and **News** call the API, which sleeps on Render's free plan, so the first request after a quiet period takes about half a minute. Setup steps are in [docs/RUNNING.md](docs/RUNNING.md#deployment).

## Run it

```bash
git clone --recurse-submodules https://github.com/abdelmalek-maskri/fplens.git
cd fplens && python3 -m pip install -r requirements.txt && (cd app && npm install)

make dev     # API on :8000, dashboard on :5173
```

That works from a fresh clone with no models on disk, because the predictions the site reads are committed as JSON. The `.joblib` files are only needed to rebuild those or to train; [docs/RUNNING.md](docs/RUNNING.md) covers both.

```bash
make test              # Python: API, snapshot job, solvers
cd app && npm test     # frontend
```

CI runs both suites plus lint and build on every push, across five jobs.

## Docs

* [Architecture](docs/ARCHITECTURE.md): system design, caching, API reference, model details
* [Running](docs/RUNNING.md): setup, models, environment variables
* [Pipeline order](docs/PIPELINE_ORDER.md): reproducing the data and models from scratch
* [Data sources](docs/DATA_SOURCES.md): attribution and licensing for every source

## Built with

Python · LightGBM · XGBoost · scikit-learn · SHAP · FastAPI · scipy (ILP) · React 19 · Vite · Tailwind

## Data and attribution

This is a non-commercial academic project. The football data belongs to its original owners:

* Historical FPL statistics from [vaastav/Fantasy-Premier-League](https://github.com/vaastav/Fantasy-Premier-League) (MIT), included as a git submodule
* Expected goals from [Understat](https://understat.com), via the [`understat`](https://github.com/amosbastian/understat) package
* Live data from the [Fantasy Premier League API](https://fantasy.premierleague.com/api/bootstrap-static/)
* Articles from [the Guardian Open Platform](https://open-platform.theguardian.com)

Full terms for each are in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). Not affiliated with or endorsed by the Premier League.

## Licence

Source code is [MIT](LICENSE). The licence covers this repository's code only, data
retrieved from third-party sources at build or run time remains subject to its own terms,
detailed in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).
