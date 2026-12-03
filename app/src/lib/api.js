const BASE_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

// Predictions are identical for every visitor and change once per gameweek, so
// the job writes them to app/public/data and they are served as static files
// from this app's own origin. No API, no CORS, no model in memory.
const SNAPSHOT_BASE = "/data";

// Generous for a static file served from this origin. If one of those takes
// half a minute, waiting longer will not help.
const DEFAULT_TIMEOUT = 30_000;

// The API sleeps after about 15 minutes idle on Render's free plan and takes
// roughly a minute to wake. At 30s the abort killed the very request that was
// doing the waking, so the first visit to a page that needs the API always
// failed and a refresh moments later always worked.
const API_TIMEOUT = 75_000;

/**
 * An HTTP failure that callers can branch on without reading the message.
 *
 * The status is what a caller means when it asks "was this file simply absent,
 * or did something break". Matching the wording instead makes a user-facing
 * string into a contract between two files: rewording it then changes
 * behaviour somewhere else, silently.
 */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request(
  base,
  path,
  { method = "GET", headers = {}, timeout = DEFAULT_TIMEOUT } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(`${base}${path}`, {
      method,
      signal: controller.signal,
      headers: { ...(method === "POST" ? { "Content-Type": "application/json" } : {}), ...headers },
    });

    if (!res.ok) {
      if (res.status === 422) {
        throw new ApiError("Invalid input — check your values and try again.", 422);
      }
      if (res.status === 404) throw new ApiError("Not found.", 404);
      // The API rate-limits squad lookups, so this is a status a visitor can
      // actually see. Retry-After is in seconds.
      if (res.status === 429) {
        const wait = Number(res.headers.get("Retry-After"));
        const when = Number.isFinite(wait) && wait > 0 ? `${wait} seconds` : "a moment";
        throw new ApiError(`Too many lookups just now. Try again in ${when}.`, 429);
      }
      const body = await res.json().catch(() => null);
      const detail = body?.detail || res.statusText;
      throw new ApiError(`${res.status}: ${detail}`, res.status);
    }

    return res.json();
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(`Request timed out: ${method} ${path}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const apiFetch = (path, opts) => request(BASE_URL, path, { timeout: API_TIMEOUT, ...opts });

// Matches the max-age on /data/* in app/public/_headers, so this never serves
// anything staler than the browser's own cache would have.
const SNAPSHOT_TTL = 600_000;

// players.json is 1.2MB of JSON and several times that once parsed, so the map
// is capped rather than left to grow across a long session.
const SNAPSHOT_MAX_ENTRIES = 8;

const snapshotCache = new Map();

// Warn once per load, not once per read. A console it has filled is a console
// nobody reads.
let schemaWarned = false;

// The in-flight or most recent /api/news promise. See getNews.
let newsHit = null;

/** Drop every memoised snapshot file. For tests, and for /api/refresh. */
export function clearSnapshotCache() {
  snapshotCache.clear();
  schemaWarned = false;
  // Memoised in this module too, so a test that clears one and not the other
  // would carry a promise across cases.
  newsHit = null;
}

/**
 * Read a snapshot file, reusing one that is already loading or recently loaded.
 *
 * Hooks fetch independently and share nothing, so two components mounting
 * together each asked for manifest.json, and revisiting a page re-downloaded
 * and re-parsed a file it had already parsed. Deduplicating here covers every
 * caller at once, which a per-hook fix would not.
 *
 * The promise is stored rather than the value, so callers that arrive while a
 * request is still in flight join it instead of starting a second one.
 */
function snapshotFetch(path, opts) {
  // No caller passes options today. If one ever does, it is asking for
  // something other than a plain read and should not be served from here.
  if (opts) return request(SNAPSHOT_BASE, path, opts);

  const hit = snapshotCache.get(path);
  if (hit && Date.now() - hit.at < SNAPSHOT_TTL) {
    // Re-inserting moves it to the end, so eviction drops the least recently
    // used file rather than the oldest one.
    snapshotCache.delete(path);
    snapshotCache.set(path, hit);
    return hit.promise;
  }

  const promise = request(SNAPSHOT_BASE, path).catch((err) => {
    // A failed read must not be remembered, or one blip breaks the page until
    // the TTL expires.
    snapshotCache.delete(path);
    throw err;
  });

  snapshotCache.set(path, { promise, at: Date.now() });
  if (snapshotCache.size > SNAPSHOT_MAX_ENTRIES) {
    snapshotCache.delete(snapshotCache.keys().next().value);
  }
  return promise;
}

// The shape of /data/*.json this build was written against. Mirrors
// SCHEMA_VERSION in job/snapshot.py, where the compatibility rules live.
export const SUPPORTED_SCHEMA_VERSION = 1;

export async function getManifest() {
  const manifest = await snapshotFetch("/manifest.json");
  // Absent means a snapshot published before versioning, which is version 1
  // by definition. Only a snapshot newer than this build is worth saying
  // anything about: an older one can only be missing fields that were added
  // since, and every reader here already tolerates that.
  const version = manifest.schema_version ?? SUPPORTED_SCHEMA_VERSION;
  if (version > SUPPORTED_SCHEMA_VERSION && !schemaWarned) {
    schemaWarned = true;
    console.warn(
      `Snapshot is schema v${version} but this build reads v${SUPPORTED_SCHEMA_VERSION}. ` +
        `Some values may be missing until the page is reloaded against a newer build.`
    );
  }
  return manifest;
}

/**
 * Predicted points for every player, from the current snapshot.
 *
 * Without a modelId this reads the manifest first to learn the default, which
 * costs a second round trip. The manifest is ~500 bytes and browser-cached, and
 * the alternative is hardcoding a model name the job already knows.
 */
export async function getPredictions(modelId) {
  const id = modelId && modelId !== "default" ? modelId : (await getManifest()).default_model;
  return snapshotFetch(`/predictions_${encodeURIComponent(id)}.json`);
}

export function getModels() {
  return snapshotFetch("/models.json");
}

// The budget is fixed at £100m, so the optimal squad is the same for everyone
// and the job solves it once rather than per request.
export function getBestSquad() {
  return snapshotFetch("/best_squad.json");
}

/**
 * Team x gameweek fixture grid with difficulty ratings.
 *
 * The snapshot holds the full window, so asking for fewer gameweeks is a
 * slice here rather than a different request.
 */
export async function getFixtures(numGws = 6) {
  const data = await snapshotFetch("/fixtures.json");
  const fixtures = Object.fromEntries(
    Object.entries(data.fixtures ?? {}).map(([team, list]) => [team, list.slice(0, numGws)])
  );
  return { ...data, fixtures };
}

export function getTeam(fplId) {
  return apiFetch(`/api/team/${encodeURIComponent(fplId)}`);
}

/**
 * Full detail for one player: prediction, history, fixtures, SHAP.
 *
 * All 654 live in one file. Gzipped that is ~100KB, paid once, so clicking
 * through players after the first costs nothing. A file each would be a smaller
 * first click but would rewrite 654 files every gameweek.
 */
export async function getPlayer(elementId) {
  const players = await snapshotFetch("/players.json");
  const player = players[elementId];
  // The file was served; this id is not in it. Same shape as a 404 so callers
  // branch on one thing, rather than on which layer noticed.
  if (!player) throw new ApiError("Not found.", 404);
  return player;
}

export function getModelInsights() {
  return snapshotFetch("/model_insights.json");
}

// Not in the snapshot. The Guardian's licence forbids retaining content beyond
// 24 hours, and the snapshot is committed, so this stays a live call.
//
// It needs its own timeout because it is the only call that can hit a sleeping
// free-tier instance and an empty server cache at once: ~43s to wake the
// container, then ~78s for the Guardian fetch. Everything else here reads a
// static file from this origin and answers in milliseconds.
//
// Memoised for a different reason than the snapshot files: not to save a
// download, but so a reader who opens this page is joining a request that
// started while they were still on another one. The TTL matches the server's
// own cache, so expiring sooner would only buy a round trip to the same
// articles.
const NEWS_TTL = 3_600_000;

export function getNews() {
  if (newsHit && Date.now() - newsHit.at < NEWS_TTL) return newsHit.promise;

  const promise = apiFetch("/api/news", { timeout: 150_000 }).catch((err) => {
    // A remembered failure would make the hook's retry a no-op and leave the
    // page broken for the rest of the hour.
    newsHit = null;
    throw err;
  });
  newsHit = { promise, at: Date.now() };
  return promise;
}

/**
 * Start the news fetch before anyone asks for it.
 *
 * This is the only call on the site that can take two minutes: the free-tier
 * instance sleeps, so a cold visit pays ~43s to wake the container and then
 * ~78s for the Guardian fetch. Nothing else touches the API on most visits,
 * so the instance is usually asleep when the news page is opened.
 *
 * Running it in the background turns that wait into time the reader spends on
 * whatever page they are already reading.
 */
export function prefetchNews() {
  // Fire and forget. The failure belongs to whoever opens the page, where it
  // can be shown; here it would only be an unhandled rejection in the console.
  getNews().catch(() => {});
}

// The snapshot always covers GW+1 through GW+3, and the planner narrows it
// locally, so there is no horizon param.
export function getMultiGW() {
  return snapshotFetch("/multi_gw.json");
}

// Lives beside /data rather than inside it: the snapshot replaces that whole
// directory each run and would wipe this file. Written by job/accuracy.py.
export function getAccuracy() {
  return request("", "/accuracy.json");
}

// Every gameweek scored so far, written beside accuracy.json by the same job.
// Holds only the per-model figures and the eleven's total, not the player
// rows, so the whole season costs less than one gameweek's detail.
export function getAccuracyHistory() {
  return request("", "/accuracy_history.json");
}

export function refresh(secret = "dev-secret") {
  // Sync drops the API's cached squads. Leaving the memoised snapshot files in
  // place would mean the button refreshes half the page and silently not the
  // other half; the next navigation now rereads them.
  clearSnapshotCache();
  return apiFetch("/api/refresh", {
    method: "POST",
    headers: { "X-Refresh-Secret": secret },
  });
}

export function health() {
  return apiFetch("/api/health");
}

export async function getStatus() {
  const { gameweek, deadline, generated_at } = await getManifest();
  // The gameweek the snapshot predicted when it ran, which is not the one in
  // progress once its deadline has gone. gameweekPhase() tells the two apart.
  return { predicted_gw: gameweek, deadline, generated_at };
}
