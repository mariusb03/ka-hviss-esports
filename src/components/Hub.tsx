import HistoryNotice from "./HistoryNotice";
import stats from "virtual:nupix-replay-stats";
import "./Hub.css";
import { lazy, Suspense, useState } from "react";
import { players } from "../data/players";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import { coverage, row } from "../data/hub";
import { publishedReview } from "../replay/published";
import { hasHighlightScan, replayVideos } from "../replay/videos";
import { canRecordHighlight } from "../replay/video-format";
import { formatMapName as mapLabel } from "../data/match-format";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { Personal, Wrapped } from "./Personal";
import Chemistry from "./Chemistry";

const Heat = lazy(() => import("./Heat"));
const Studio = lazy(() => import("./Studio"));
const Room = lazy(() => import("../features/team-room"));
const TV = lazy(() => import("./Channel"));
const Edition = lazy(() => import("./Edition"));
const tabs = {
  weekly: "Weekly magazine",
  awards: "Season awards",
  tv: "Nupix TV",
  room: "Team room",
  overview: "My season",
  chemistry: "Chemistry",
  maps: "Heatmaps",
  studio: "Studio",
  wrapped: "Wrapped",
  replays: "Replay desk",
};
const sections = [
  ["Performance", ["overview", "weekly", "awards", "wrapped"]],
  ["Team", ["chemistry", "maps"]],
  ["Video", ["tv", "studio", "replays"]],
] as const;
const key = "nupix:me";
function identity() {
  try {
    return players.find((p) => p.steamId === localStorage.getItem(key));
  } catch {
    return undefined;
  }
}
function Desk({ games }: { games: Game[] }) {
  const [gaps, filter] = useState(false);
  const [limit, more] = useState(20);
  const rows = games.map((g) =>
    coverage(
      g,
      (k) => !!publishedReview(k),
      (k) => replayVideos(k).length,
      hasHighlightScan,
    ),
  );
  const missingStats = rows.filter((r) => r.replay && !stats[r.replay]?.length);
  const [state, select] = useState("");
  const category = (r: (typeof rows)[number]) =>
    r.replay
      ? "Replay ready"
      : r.count
        ? "Clips only"
        : !Number.isFinite(Date.parse(r.g.finishedAt))
          ? "Unknown"
          : !canRecordHighlight(r.g.finishedAt)
            ? "Before auto-recording"
            : "Check on PC";
  const list = rows.filter((r) => (!gaps || !r.replay) && (!state || category(r) === state));
  return (
    <>
      <div className="hub-card">
        <small>Archive coverage</small>
        <h2>
          {rows.filter((r) => r.replay).length} / {games.length} replays
        </h2>
        <p>
          Steam coverage starts at each teammate’s first code. Downloads pause during CS2. Missing clips alone
          don’t mean a recording failed.
        </p>
        {missingStats.length > 0 && (
          <details>
            <summary>{missingStats.length} playable replays without player stats</summary>
            <p>
              These older reviews have no player stat rows. They do not count toward demo rankings. Import the
              original demo to review it locally.
            </p>
            <ul>
              {missingStats.map(({ g, replay }) => (
                <li key={g.id}>
                  <a href={"#review-" + replay}>
                    {mapLabel(g.map)} {g.teamScore?.join("–")} · {g.finishedAt.slice(0, 10)}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        <a href="nupix-recorder-status://open">Queue & failures on recorder PC ↗</a> ·{" "}
        <a href="#import">Import demo</a>
      </div>
      <div className="pills">
        <button
          aria-pressed={!state && !gaps}
          onClick={() => {
            filter(false);
            select("");
          }}
        >
          All
        </button>
        {[...new Set(rows.map(category))].map((k) => (
          <button
            key={k}
            aria-pressed={k === state}
            onClick={() => {
              filter(false);
              select(k);
              more(20);
            }}
          >
            {k} · {rows.filter((r) => category(r) === k).length}
          </button>
        ))}
      </div>
      <p>Older matches can still be imported. Check download progress and teammate access on the recorder PC.</p>
      <label>
        <input
          type="checkbox"
          checked={gaps}
          onChange={(e) => {
            select("");
            filter(e.target.checked);
          }}
        />{" "}
        Missing replays only ({rows.filter((r) => !r.replay).length})
      </label>
      {list.slice(0, limit).map(({ g, replay, video, count, scanned }) => (
        <div className="hub-line" key={g.id}>
          <a href={"#review-" + (replay ?? g.id)}>
            {mapLabel(g.map)} {g.teamScore?.join("–")} · {g.finishedAt.slice(0, 10)}
          </a>
          <span>
            {category({ g, replay, video, count, scanned })}
            {!replay && (
              <small>
                {" "}
                ·{" "}
                {video
                  ? "Clips published without a map replay"
                  : canRecordHighlight(g.finishedAt)
                    ? "No published demo yet. Check Steam access on the recorder."
                    : "Outside automatic recording dates. Import a demo."}
              </small>
            )}
          </span>
          {video ? (
            <a href={"#review-" + video + "/highlights"}>{count} clips</a>
          ) : (
            <span>
              {scanned
                ? "No qualifying clips"
                : !canRecordHighlight(g.finishedAt)
                  ? "Outside recording window"
                  : replay
                    ? "Scan pending"
                    : "Waiting for demo"}
            </span>
          )}
          {!replay &&
            (canRecordHighlight(g.finishedAt) ? (
              <a href={"#review-" + g.id}>Add code →</a>
            ) : (
              <a href="#import">Import demo</a>
            ))}
          {canRecordHighlight(g.finishedAt) && (
            <a href={"nupix-record-match://" + (replay ?? g.id)}>Check on PC</a>
          )}
        </div>
      ))}
      {limit < list.length && <button onClick={() => more(limit + 20)}>Show more</button>}
    </>
  );
}
export default function Hub({ tab }: { tab: string }) {
  const { data, error, retry } = useResource(loadTeamHistory);
  const [chosen, choose] = useState(
    () =>
      players.find((p) => p.steamId === new URLSearchParams(location.hash.split("?")[1]).get("film"))?.steamId ??
      identity()?.steamId ??
      "",
  );
  const [temporary, warn] = useState(false);
  const player = players.find((p) => p.steamId === chosen) ?? players[0];
  const games = data?.matches ?? [];
  const mine = games.filter((g) => row(g, player.steamId));
  return (
    <section className="hub" data-hub={tab}>
      {tab === "room" ? <a href="#hub">Back to team hub</a> : <small className="hub-label">Team hub</small>}
      <h1>
        {tabs[tab as keyof typeof tabs] && Object.hasOwn(tabs, tab) ? tabs[tab as keyof typeof tabs] : "My season"}
      </h1>
      {tab !== "room" && (
        <>
          <label className="hub-picker">
            Section{" "}
            <select value={tab} onChange={(e) => (location.hash = "#hub?tab=" + e.target.value)}>
              {sections.map(([label, keys]) => (
                <optgroup key={label} label={label}>
                  {keys.map((k) => (
                    <option key={k} value={k}>
                      {tabs[k]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <nav aria-label="Team hub">
            {sections.map(([label, keys]) => (
              <div key={label}>
                <small>{label}</small>
                <div>
                  {keys.map((id) => (
                    <a key={id} aria-current={id === tab ? "page" : undefined} href={"#hub?tab=" + id}>
                      {tabs[id]}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </>
      )}
      {!["tv", "weekly", "awards"].includes(tab) && tab !== "replays" && tab !== "maps" && (
        <div className="hub-line">
          <label>
            {tab === "room" ? "Practice player" : "Player"}{" "}
            <select
              value={chosen}
              onChange={(e) => {
                choose(e.target.value);
                try {
                  if (e.target.value) localStorage.setItem(key, e.target.value);
                  else localStorage.removeItem(key);
                } catch {
                  warn(true);
                }
              }}
            >
              <option value="">Preview · {players[0].name}</option>
              {players.map((p) => (
                <option value={p.steamId} key={p.steamId}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <span>
            {temporary
              ? "Session only"
              : chosen
                ? "Saved on this device · select Preview to clear"
                : tab === "room"
                  ? "For local picks only"
                  : "Preview only · choose your player to save"}
          </span>
        </div>
      )}
      <Suspense fallback={<p>Loading…</p>}>
        {error ? (
          <button onClick={retry}>Retry history</button>
        ) : !data ? (
          <p>Reading match history…</p>
        ) : (
          <>
            <HistoryNotice coverage={data.coverage} retry={retry} />
            {!data.live && (
              <p>
                Showing saved history. <button onClick={retry}>Retry live feed</button>
              </p>
            )}
          </>
        )}
        {tab === "room" ? (
          <Room history={data} key={player.steamId} player={player.steamId} />
        ) : !data ? null : tab === "weekly" || tab === "awards" ? (
          <Edition key={tab} games={games} season={tab === "awards"} />
        ) : tab === "tv" ? (
          <TV />
        ) : tab === "replays" ? (
          <Desk games={games} />
        ) : tab === "chemistry" ? (
          <Chemistry games={games} player={player} />
        ) : tab === "maps" ? (
          <Heat games={games} player={player} />
        ) : tab === "studio" ? (
          <Studio player={player} />
        ) : tab === "wrapped" ? (
          <Wrapped key={player.steamId} games={mine} player={player} />
        ) : (
          <Personal key={player.steamId} games={games} player={player} />
        )}
      </Suspense>
    </section>
  );
}
