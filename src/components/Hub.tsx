import { identity, rememberPlayer } from "../data/identity";
import { matchRounds } from "virtual:nupix-replay-competition";
import { mapPhoto, portrait } from "../data/stage";
import { SquadGoals } from "../features/arcade";
import { MatchStory } from "../features/stories";
import HistoryNotice from "./HistoryNotice";
import stats from "virtual:nupix-replay-stats";
import "./Hub.css";
import { lazy, Suspense, useMemo, useState } from "react";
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

const Hall = lazy(() => import("../features/chronicle/Hall"));
const Sessions = lazy(() => import("../features/sessions"));
const Builder = lazy(() => import("../features/squad-builder"));
import { Ranked, Inbox, usePublishBadge } from "../features/ranked";
const Cup = lazy(() => import("../features/arcade/Cup"));
const Arcade = lazy(() => import("../features/arcade/Arcade"));
const TacticalRoom = lazy(() => import("../features/tactical-room"));
const Studio = lazy(() => import("./Studio"));
const Room = lazy(() => import("../features/team-room"));
const TV = lazy(() => import("./Channel"));
const Edition = lazy(() => import("./Edition"));
const tabs = {
  squad: "Team HQ",
  night: "Match Night HQ",
  hall: "Hall of Fame",
  sessions: "Session reports",
  inbox: "Notifications",
  ranked: "Ranked seasons",
  cup: "Squad Cup",
  arcade: "Arcade",
  weekly: "Weekly magazine",
  awards: "Season awards",
  tv: "Nupix TV",
  room: "Team room",
  overview: "My season",
  builder: "Squad Builder",
  chemistry: "Chemistry",
  maps: "Tactical Map Room",
  studio: "Studio",
  wrapped: "Wrapped",
  replays: "Replay desk",
};
const sections = [
  ["Squad", ["squad", "night", "sessions", "builder", "cup", "weekly", "room"]],
  ["Progress", ["overview", "hall", "ranked", "inbox", "arcade", "awards", "wrapped"]],
  ["Analysis", ["chemistry", "maps"]],
  ["Video", ["tv", "studio", "replays"]],
] as const;
function Desk({ games }: { games: Game[] }) {
  const [query, search] = useState("");
  const [gaps, filter] = useState(false);
  const [limit, more] = useState(20);
  const rows = useMemo(
    () =>
      games.map((g) =>
        coverage(
          g,
          (k) => !!publishedReview(k),
          (k) => replayVideos(k).length,
          hasHighlightScan,
        ),
      ),
    [games],
  );
  const missingStats = rows.filter((r) => r.replay && !stats[r.replay]?.length);
  const [state, select] = useState(rows.some((r) => r.replay) ? "Replay ready" : "");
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
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searched = rows.filter((r) => {
    if (!terms.length) return true;
    const game = r.g;
    const names = players.filter((p) => row(game, p.steamId)).map((p) => p.name);
    const text = [mapLabel(game.map), game.finishedAt.slice(0, 10), ...names].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const list = searched.filter((r) => (!gaps || !r.replay) && (!state || category(r) === state));
  function reset() {
    filter(false);
    select("");
    search("");
    more(20);
  }
  return (
    <>
      <details className="hub-card desk-help">
        <summary>
          Archive coverage · {rows.filter((r) => r.replay).length} of {games.length} replays
        </summary>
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
      </details>
      <label className="desk-search">
        Find a match
        <input
          type="search"
          placeholder="Map, player or YYYY-MM-DD"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            more(20);
          }}
        />
      </label>
      <div className="pills">
        <button
          aria-pressed={!state && !gaps}
          onClick={() => {
            filter(false);
            select("");
            more(20);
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
            {k} · {searched.filter((r) => category(r) === k).length}
          </button>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={gaps}
          onChange={(e) => {
            select("");
            filter(e.target.checked);
            more(20);
          }}
        />{" "}
        Missing replays only ({searched.filter((r) => !r.replay).length})
      </label>
      <div className="desk-status">
        <span role="status">
          {list.length
            ? "Showing " + Math.min(limit, list.length) + " of " + list.length + " matches"
            : "No matches found"}
        </span>
        {(query || gaps || state) && <button onClick={reset}>Clear filters</button>}
      </div>
      {list.slice(0, limit).map(({ g, replay, video, count, scanned }) => (
        <div className="hub-line desk-game" key={g.id}>
          <img src={mapPhoto(g.map)} alt="" loading="lazy" width="80" height="48" />
          <a href={"#review-" + (replay ?? g.id)}>
            {mapLabel(g.map)} {g.teamScore?.join("–")} · {g.finishedAt.slice(0, 10)}
          </a>
          <span>
            {replay ? (
              <>
                <a href={"#review-" + replay + "/rounds"}>Play replay →</a>
                {!!matchRounds[replay]?.results.length && (
                  <details className="desk-rounds">
                    <summary>Rounds</summary>
                    <div>
                      {matchRounds[replay]?.results.map((r) => (
                        <a
                          key={r.number}
                          aria-label={"Open round " + r.number}
                          href={"#review-" + replay + "/rounds/" + r.number}
                        >
                          {r.number}
                        </a>
                      ))}
                    </div>
                  </details>
                )}
              </>
            ) : (
              category({ g, replay, video, count, scanned })
            )}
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
export default function Hub({ tab, view }: { tab: string; view: string }) {
  const { data, error, retry, refresh } = useResource(loadTeamHistory);
  const [chosen, choose] = useState(
    () =>
      players.find((p) => p.steamId === new URLSearchParams(location.hash.split("?")[1]).get("film"))?.steamId ??
      identity()?.steamId ??
      "",
  );
  const [temporary, warn] = useState(false);
  const player = players.find((p) => p.steamId === chosen) ?? players[0];
  usePublishBadge(data, identity());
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
      {![
        "hall",
        "night",
        "sessions",
        "ranked",
        "builder",
        "chemistry",
        "squad",
        "cup",
        "tv",
        "weekly",
        "awards",
      ].includes(tab) &&
        tab !== "replays" &&
        tab !== "maps" && (
          <div className="hub-line">
            <label>
              {tab === "room" ? "Practice player" : "Player"}{" "}
              <select
                value={chosen}
                onChange={(e) => {
                  choose(e.target.value);
                  warn(!rememberPlayer(e.target.value));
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
        ) : !data ? null : tab === "squad" ? (
          <div className="arc squad-home">
            <a className="surface-button" href="#hub?tab=night">
              Match Night HQ ↗
            </a>
            <div className="squad-lineup">
              {players.map((p) => (
                <a href={"#player/" + p.steamId} key={p.steamId}>
                  <img {...portrait(p)} alt={p.name} title={p.name} />
                </a>
              ))}
            </div>
            <SquadGoals games={games} />
            <nav aria-label="Squad actions">
              <a href="#hub?tab=maps">Tactical Map Room ↗</a>
              <a href="#hub?tab=builder">Squad Builder ↗</a>
              <a href="#hub?tab=chemistry">Player chemistry ↗</a>
              <a href="#hub?tab=cup">Squad Cup ↗</a>
              <a href="#hub?tab=hall">Hall of Fame ↗</a>
              <a href="#hub?tab=weekly">Weekly report ↗</a>
              <a href="#hub?tab=room">Team room ↗</a>
              <a href="#hub?tab=overview">My season ↗</a>
            </nav>
          </div>
        ) : tab === "sessions" ? (
          <Sessions history={data} match={new URLSearchParams(location.hash.split("?")[1]).get("match")} />
        ) : tab === "hall" ? (
          <Hall games={games} />
        ) : tab === "night" ? (
          <Builder key={view} games={games} night refresh={refresh} />
        ) : tab === "builder" ? (
          <Builder games={games} />
        ) : tab === "inbox" ? (
          identity() === player ? (
            <Inbox key={player.steamId} player={player} data={data} />
          ) : (
            <p role="status">Choose your player above to see your notifications and weekly rival.</p>
          )
        ) : tab === "ranked" ? (
          <Ranked
            key={location.hash}
            games={games}
            partial={!data.live || data.incomplete}
            initial={new URLSearchParams(location.hash.split("?")[1]).get("contender") ?? player.steamId}
          />
        ) : tab === "cup" ? (
          <Cup games={games} partial={!data.live || data.incomplete} me={identity()?.steamId ?? ""} />
        ) : tab === "arcade" ? (
          <Arcade key={player.steamId} games={games} player={player} />
        ) : tab === "weekly" || tab === "awards" ? (
          <Edition key={tab} games={games} season={tab === "awards"} />
        ) : tab === "tv" ? (
          <TV />
        ) : tab === "replays" ? (
          <Desk games={games} />
        ) : tab === "chemistry" ? (
          <Chemistry games={games} player={player} />
        ) : tab === "maps" ? (
          <TacticalRoom key={location.hash} games={games} player={player} />
        ) : tab === "studio" ? (
          <Studio player={player} />
        ) : tab === "wrapped" ? (
          <Wrapped key={player.steamId} games={mine} player={player} />
        ) : (
          <>
            <MatchStory key={"story-" + player.steamId} games={games} player={player} />
            <Personal key={player.steamId} games={games} player={player} />
          </>
        )}
      </Suspense>
    </section>
  );
}
