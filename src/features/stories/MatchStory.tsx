import { ids } from "../../data/hub";
import { MapRun } from "../../components/MapRun";
import { RankMoment } from "../ranked";
import type { TeamHistory } from "../../data/team-history";
import { type CSSProperties, useState } from "react";
import { players, type Player } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";
import { formatDate, mapLabel } from "../../data/match-format";
import type { ArchivedStatMatch } from "../../data/match-stat-history";
import { storyFor } from "./story";
import "./stories.css";

type Games = ArchivedStatMatch[];
const label = (game: Games[number]) =>
  mapLabel(game.map || "Match") + " · " + formatDate(game.finishedAt, "en-GB");
const stats = (game: Games[number], id: string) => "#review-" + game.id + "/stats?player=" + id;
const show = (n: number) => Number(n.toFixed(1));

export function MatchStory({
  evidence,
  games,
  player,
  choose,
}: {
  games: Games;
  player: Player;
  evidence?: Games;
  choose?: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [opponent, pick] = useState("");
  const [sameMap, filter] = useState(false);
  const recent = storyFor(games, player.steamId);
  const scored = evidence?.find((g) => recent && ids(g).includes(recent.latest.id));
  if (!recent)
    return (
      <p className="story-empty">
        No recent games for {player.name}. <a href={"#player/" + player.steamId}>Open player report →</a>
      </p>
    );
  const map = recent.latest.map;
  const result =
    sameMap && map
      ? (storyFor(
          games.filter((g) => g.map === map),
          player.steamId,
        ) ?? recent)
      : recent;
  const { latest, current, unit, previous, average, delta, rivals } = result;
  const rival = rivals.find((r) => r.player.steamId === opponent) ?? rivals[0];
  const bars = current === undefined ? [] : [...previous].reverse().concat({ value: current, game: latest });
  const max = Math.max(1, ...bars.map((b) => b.value));
  const best = previous.reduce<(typeof previous)[number] | undefined>(
    (b, s) => (!b || b.value < s.value ? s : b),
    undefined,
  );
  const close = rival?.rounds[0];
  const photoFinish = close?.game.key === latest.key && Math.abs(close.margin) <= 1;
  const target = delta !== undefined && delta < 0 && best ? best.game : latest;
  const peak = best && current !== undefined && current > best.value && previous.length >= 2;
  const name = player.name;
  return (
    <section className="story" aria-label="Match story" data-summary={!!choose && !open} data-peak={peak}>
      <div className="story-top">
        <strong>Match story</strong>
        {choose && (
          <select
            aria-label="Story player"
            value={player.steamId}
            onChange={(e) => {
              pick("");
              filter(false);
              choose(e.target.value);
            }}
          >
            {players
              .filter((p) => games[0]?.stats.some((s) => s.steam64_id === p.steamId))
              .map((p) => (
                <option key={p.steamId} value={p.steamId}>
                  {p.name}
                </option>
              ))}
          </select>
        )}
        {map && (
          <button type="button" aria-pressed={sameMap} onClick={() => filter(!sameMap)}>
            {mapLabel(map)} only
          </button>
        )}
      </div>
      <div className="story-body">
        <div className="story-copy" key={player.steamId + String(sameMap) + latest.key}>
          <a href={"#player/" + player.steamId} aria-label={name + " profile"}>
            <img {...portrait(player)} alt="" />
          </a>
          <div aria-live="polite">
            <small>
              {peak ? "New " + (previous.length + 1) + "-game high · " : ""}
              {label(latest)}
            </small>
            <h2>
              {name} {current === undefined ? "· Stats pending" : "· " + show(current) + " " + unit}
            </h2>
            <p>
              {delta === undefined || average === undefined
                ? "No comparable baseline yet."
                : (delta === 0 ? "Level with" : Math.abs(delta) + " " + unit + (delta > 0 ? " above" : " below")) +
                  " the previous " +
                  previous.length +
                  "-game average (" +
                  show(average) +
                  ")."}
            </p>
          </div>
        </div>
        {bars.length > 0 && (
          <div className="story-bars">
            <small>{unit} · oldest to latest</small>
            <div>
              {bars.map(({ game, value }) => (
                <a
                  key={game.key}
                  href={stats(game, player.steamId)}
                  title={label(game)}
                  aria-label={label(game) + " · " + show(value) + " " + unit}
                >
                  {show(value)}
                  <i style={{ height: Math.max(2, (32 * value) / max) }} />
                </a>
              ))}
            </div>
          </div>
        )}
        {rival && (
          <div className="story-race">
            <small>
              Kill race · {rival.rounds.length} shared {rival.rounds.length === 1 ? "game" : "games"}
            </small>
            <div>
              <img {...portrait(rival.player)} alt="" />
              <select aria-label="Rival" value={rival.player.steamId} onChange={(e) => pick(e.target.value)}>
                {rivals.map((r) => (
                  <option value={r.player.steamId} key={r.player.steamId}>
                    {r.player.name}
                  </option>
                ))}
              </select>
            </div>
            <p>
              {name} led {rival.ahead} · trailed {rival.behind} · tied {rival.tied}
            </p>
            <div className="story-run">
              {[...rival.rounds].reverse().map(({ game, margin }) => (
                <a
                  key={game.key}
                  href={"#review-" + game.id}
                  title={label(game)}
                  aria-label={label(game) + " · " + name + " kill difference " + margin}
                  data-side={Math.sign(margin)}
                >
                  {margin > 0 ? "+" : ""}
                  {margin}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
      {(!choose || evidence) && (
        <MapRun
          games={evidence ?? games}
          game={scored ? { ...latest, previousIds: ids(scored) } : latest}
          id={player.steamId}
          name={player.name}
        />
      )}
      {choose && (
        <button type="button" className="story-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Less detail −" : "Form, rivalry & next round +"}
        </button>
      )}
      {result.tip && (
        <p className="round-tip">
          <b>Next round</b> {result.tip}
        </p>
      )}
      <footer>
        <a href={stats(target, player.steamId)}>
          {target !== latest && best
            ? "Revisit " +
              mapLabel(target.map || "match") +
              " · " +
              show(best.value) +
              " " +
              unit +
              ". Compare that performance with this game"
            : delta !== undefined && delta > 0
              ? "Review what worked on " + mapLabel(map || "this map")
              : "Set a benchmark with the latest match stats"}{" "}
          →
        </a>
        {photoFinish && rival && (
          <a href={stats(latest, rival.player.steamId)}>
            {close.margin === 0 ? "Dead heat" : "One kill apart"} · Compare with {rival.player.name} →
          </a>
        )}
        {choose && <a href={"#hub?film=" + player.steamId}>Season report →</a>}
      </footer>
    </section>
  );
}

export function HomeStory({
  games,
  me,
  focus,
  choose,
  history,
  notify,
}: {
  history?: TeamHistory;
  notify?: Player;
  games: Games;
  me?: Player;
  focus?: Player;
  choose: (id: string) => void;
}) {
  const active = players.filter((p) => games[0]?.stats.some((s) => s.steam64_id === p.steamId));
  const latest = games[0];
  const satOut = me && !active.some((p) => p.steamId === me.steamId);
  const featured =
    active.find((p) => p.steamId === focus?.steamId) ??
    active.find((p) => p.steamId === me?.steamId) ??
    active.sort((a, b) => {
      const kills = (p: Player) => latest?.stats.find((s) => s.steam64_id === p.steamId)?.total_kills ?? -1;
      return kills(b) - kills(a);
    })[0];
  const [details, showDetails] = useState(false);
  if (!featured) return me && history ? <RankMoment home viewer={me} data={history} /> : null;
  const report = storyFor(games, featured.steamId);
  const delta = report?.delta;
  const led =
    report?.unit === "ADR" &&
    report.current != null &&
    active.length > 1 &&
    active.every(
      (p) => (latest.stats.find((s) => s.steam64_id === p.steamId)?.dpr ?? Infinity) <= report.current!,
    );
  const yours = me === featured;
  return (
    <div className="story-slot">
      <div className="od-story" style={{ "--scene": "url(" + mapPhoto(latest.map) + ")" } as CSSProperties}>
        <img className="od-photo" {...portrait(featured)} alt="" />
        <div className="od-in">
          <button className="od-story-open" aria-expanded={details} onClick={() => showDetails(!details)}>
            ✦&emsp;{yours ? "Your match story" : "Match story"}
          </button>
          <div>
            <h2>
              {featured.name}{" "}
              <span className="od-mint">
                / {report?.current == null ? "—" : show(report.current)} {report?.unit}
              </span>
            </h2>
            <p>
              {delta == null
                ? "No comparable baseline yet."
                : (delta === 0
                    ? "Level with"
                    : (delta > 0 ? "Up " : "Down ") +
                      Math.abs(delta) +
                      (report?.unit === "ADR" ? " damage per round" : " kills") +
                      " over") +
                  (yours ? " your" : " the") +
                  " previous " +
                  report?.previous.length +
                  " games."}{" "}
              {led
                ? (yours ? "You" : featured.name) + " led the squad on " + mapLabel(latest.map || "this map") + "."
                : ""}
            </p>
          </div>
          <a className="od-mint" href={"#review-" + latest.id + "/debrief?player=" + featured.steamId}>
            Open {yours ? "your" : featured.name + "’s"} debrief&emsp;↗
          </a>
        </div>
      </div>
      {history && (
        <RankMoment
          home
          data={history}
          match={latest.id}
          player={satOut ? undefined : (me ?? featured)}
          viewer={me}
          notify={notify}
        />
      )}
      {satOut && (
        <p>
          {me.name} sat out · Showing {featured.name}’s match story.{" "}
          <a href={"#player/" + me.steamId}>Your profile →</a>
        </p>
      )}
      {details && (
        <MatchStory
          evidence={history?.incomplete ? undefined : history?.matches}
          games={games}
          player={featured}
          choose={choose}
        />
      )}
    </div>
  );
}
