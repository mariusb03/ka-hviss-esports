import { Rivalry } from "./Career";
import { MatchRivals, Versus } from "./Versus";
import { usePlayerQuery } from "../features/players/player-query";
import { useState } from "react";
import { players, type Player } from "../data/players";
import { pairPlayerMaps, type PlayerMapRow } from "../../shared/player-maps";
import type { ComparisonData } from "../../server/application/playerService";
import { mapLabel as mapName } from "../data/match-format";
import { matchesAsTeammates, premierChanges, type MatchPlayerStats } from "../data/shared-matches";
import RatingHistory from "../features/players/ratings/RatingHistory";
import "./PlayerComparison.css";

type PlayerResult = { id: string; data?: ComparisonData; error?: string };

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const matchDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});
const points = new Intl.NumberFormat("en-US");
const delta = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const rating = new Intl.NumberFormat("en-US", {
  signDisplay: "exceptZero",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const outcomes: Record<string, string> = {
  win: "Win",
  won: "Win",
  loss: "Loss",
  lost: "Loss",
  tie: "Draw",
  draw: "Draw",
};
const matchModes: Record<string, string> = {
  matchmaking: "Premier",
  matchmaking_competitive: "Competitive",
  matchmaking_wingman: "Wingman",
  faceit: "FACEIT",
};
const matchPageSize = 10;

function usePlayerData(steamId: string) {
  const { data, loading, error, retry } = usePlayerQuery(steamId, "comparison");
  const result = loading
    ? undefined
    : { id: steamId, data, error: error ? "Player stats are temporarily unavailable." : undefined };
  return { result, retry };
}

function RecentForm({
  player,
  result,
  retry,
  index,
}: {
  player: Player;
  result?: PlayerResult;
  retry: () => void;
  index: number;
}) {
  const premier = result?.data?.premier;
  const currentRating = premier?.currentRating;
  return (
    <section className="comparison-form" aria-label={`${player.name} recent form`}>
      <header>
        <img src={player.image} alt="" width="44" height="44" />
        <div>
          <h3>
            <a href={`#player/${player.steamId}`}>
              <span className="comparison-dot" style={{ background: `var(--comparison-player-${index + 1})` }} />
              {player.name}
            </a>
          </h3>
          {typeof currentRating === "number" && currentRating > 0 && <p>{points.format(currentRating)} Premier</p>}
        </div>
      </header>
      {!result && (
        <p className="comparison-state" role="status">
          Loading player stats…
        </p>
      )}
      {result?.error && (
        <div className="comparison-state">
          <p role="status">{result.error}</p>
          <button type="button" className="surface-button" onClick={retry}>
            Retry {player.name}
          </button>
        </div>
      )}
      {premier &&
        (premier.recent.length ? (
          <>
            <dl className="comparison-metrics">
              <div>
                <dt>Avg. Leetify</dt>
                <dd>{premier.recentRating === null ? "—" : rating.format(premier.recentRating * 100)}</dd>
              </div>
              <div>
                <dt>Last 5 rating change</dt>
                <dd>{premier.ratingChange === null ? "—" : delta.format(premier.ratingChange)}</dd>
              </div>
            </dl>
            <ol className="comparison-results">
              {premier.recent.map((match) => {
                const outcome = outcomes[match.outcome] ?? "Unknown";
                return (
                  <li key={match.id}>
                    <span className={`match-result match-result--${outcome.toLowerCase()}`}>{outcome}</span>
                    <span>
                      {mapName(match.map_name)}
                      <time dateTime={match.finished_at}>{dateFormat.format(new Date(match.finished_at))}</time>
                    </span>
                    <strong>{match.change === null ? "—" : delta.format(match.change)}</strong>
                  </li>
                );
              })}
            </ol>
          </>
        ) : (
          <p className="comparison-state">No rated Premier matches.</p>
        ))}
    </section>
  );
}

function MapPerformance({ map }: { map?: PlayerMapRow }) {
  if (!map) return <span className="nupix-muted">—</span>;
  return (
    <>
      <p className="comparison-map-record">
        {map.games} {map.games === 1 ? "game" : "games"} · {map.wins}W {map.draws}D {map.losses}L
      </p>
      <dl className="comparison-map-metrics">
        <div>
          <dt>K/D</dt>
          <dd>{map.kd?.toFixed(2) ?? "—"}</dd>
        </div>
        <div>
          <dt>ADR</dt>
          <dd>{map.adr?.toFixed(1) ?? "—"}</dd>
        </div>
        <div>
          <dt>Leetify</dt>
          <dd>{map.leetify === null ? "—" : rating.format(map.leetify * 100)}</dd>
        </div>
      </dl>
    </>
  );
}

function matchStat(value: number | null | undefined, digits = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "—";
}

function SharedPlayerStats({
  player,
  stats,
  change,
  index,
}: {
  player: Player;
  stats: MatchPlayerStats;
  change?: number | null;
  index: number;
}) {
  return (
    <section className="together-player" aria-label={`${player.name} match stats`}>
      <h3>
        <span className="comparison-dot" style={{ background: `var(--comparison-player-${index + 1})` }} />
        {player.name}
      </h3>
      <dl className="together-metrics">
        <div>
          <dt title="Kills, deaths and assists">K / D / A</dt>
          <dd>
            {[stats.total_kills, stats.total_deaths, stats.total_assists]
              .map((value) => matchStat(value))
              .join(" / ")}
          </dd>
        </div>
        <div>
          <dt>K/D</dt>
          <dd>{matchStat(stats.kd_ratio, 2)}</dd>
        </div>
        <div>
          <dt title="Average damage per round">ADR</dt>
          <dd>{matchStat(stats.dpr, 1)}</dd>
        </div>
        <div>
          <dt>Leetify</dt>
          <dd>
            {typeof stats.leetify_rating === "number" && Number.isFinite(stats.leetify_rating)
              ? rating.format(stats.leetify_rating * 100)
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Premier change</dt>
          <dd>{change == null ? "—" : delta.format(change)}</dd>
        </div>
      </dl>
    </section>
  );
}

function TogetherMatches({
  left,
  right,
  first,
  second,
}: {
  left: Player;
  right: Player;
  first: ReturnType<typeof usePlayerData>;
  second: ReturnType<typeof usePlayerData>;
}) {
  const [visible, setVisible] = useState(matchPageSize);
  const leftData = first.result?.data;
  const rightData = second.result?.data;
  const shared = matchesAsTeammates(
    leftData?.matches ?? [],
    rightData?.matches ?? [],
    left.steamId,
    right.steamId,
  );
  const leftChanges = premierChanges(leftData?.premier.history ?? []);
  const rightChanges = premierChanges(rightData?.premier.history ?? []);

  return (
    <section className="comparison-section" aria-labelledby="comparison-together-title">
      <h2 id="comparison-together-title">Matches played together</h2>
      {shared.length > 0 && (
        <small>
          {shared.length} shared · {matchDate.format(new Date(shared.at(-1)!.date))} –{" "}
          {matchDate.format(new Date(shared[0].date))}
        </small>
      )}
      <p>Matches where both players were on the same team, newest first.</p>
      {(!first.result || !second.result) && (
        <p className="comparison-state" role="status">
          Checking both players’ match histories…
        </p>
      )}
      {([first, second] as const).map(
        ({ result, retry }, index) =>
          result?.error && (
            <div className="comparison-state" key={result.id}>
              <p role="status">Couldn’t load {index === 0 ? left.name : right.name}’s match history.</p>
              <button className="surface-button" type="button" onClick={retry}>
                Retry {index === 0 ? left.name : right.name}
              </button>
            </div>
          ),
      )}
      {leftData &&
        rightData &&
        (shared.length ? (
          <>
            <p role="status">
              Showing {Math.min(visible, shared.length)} of {shared.length} shared{" "}
              {shared.length === 1 ? "match" : "matches"}
            </p>
            <MatchRivals games={shared} left={left.name} right={right.name} />
            <ol className="together-list" aria-label="Shared match comparisons">
              {shared.slice(0, visible).map((match) => {
                const result =
                  match.score &&
                  (match.score.own > match.score.opponent
                    ? "Win"
                    : match.score.own < match.score.opponent
                      ? "Loss"
                      : "Draw");
                return (
                  <li key={match.id}>
                    <article
                      className="together-match"
                      aria-label={`${mapName(match.map)} · ${matchDate.format(new Date(match.date))}`}
                    >
                      <header className="together-match__info">
                        <div className="match-row__meta">
                          {result && (
                            <span className={`match-result match-result--${result.toLowerCase()}`}>{result}</span>
                          )}
                          <span>{matchModes[match.mode] ?? match.mode.replaceAll("_", " ")}</span>
                        </div>
                        <h3>
                          {mapName(match.map)}{" "}
                          {match.score && (
                            <strong>
                              {match.score.own}–{match.score.opponent}
                            </strong>
                          )}
                        </h3>
                        <time dateTime={match.date}>{matchDate.format(new Date(match.date))}</time>
                        <a className="back-link" href={`#review-${match.id}`}>
                          Review match <span aria-hidden="true">→</span>
                        </a>
                      </header>
                      <SharedPlayerStats
                        player={left}
                        stats={match.left}
                        change={leftChanges.get(match.id)}
                        index={0}
                      />
                      <SharedPlayerStats
                        player={right}
                        stats={match.right}
                        change={rightChanges.get(match.id)}
                        index={1}
                      />
                    </article>
                  </li>
                );
              })}
            </ol>
            {visible < shared.length && (
              <button
                type="button"
                className="surface-button"
                onClick={() => setVisible((count) => count + matchPageSize)}
              >
                Show more matches
              </button>
            )}
          </>
        ) : (
          <p className="comparison-state" role="status">
            No matches as teammates in the available histories.
          </p>
        ))}
    </section>
  );
}

export default function PlayerComparison({ left, right }: { left: Player; right: Player }) {
  const [togetherOnly, setTogetherOnly] = useState(false);
  const first = usePlayerData(left.steamId);
  const second = usePlayerData(right.steamId);
  const leftData = first.result?.data;
  const rightData = second.result?.data;
  const shared = matchesAsTeammates(
    leftData?.matches ?? [],
    rightData?.matches ?? [],
    left.steamId,
    right.steamId,
  );
  const pending = !first.result || !second.result;
  const maps = pairPlayerMaps(leftData?.maps.rows ?? [], rightData?.maps.rows ?? []);
  const pair = [left, right].map((player, index) => {
    const premier = (index === 0 ? leftData : rightData)?.premier;
    return {
      name: player.name,
      steamId: player.steamId,
      currentRating: premier?.currentRating ?? null,
      history: premier?.history ?? [],
    };
  });

  function select(index: number, steamId: string) {
    window.location.assign(
      index === 0 ? `#compare/${steamId}/${right.steamId}` : `#compare/${left.steamId}/${steamId}`,
    );
  }

  return (
    <section className="team player-comparison" aria-labelledby="comparison-title">
      <a className="back-link" href="#teams">
        ← Roster
      </a>
      <header className="comparison-header">
        <h1 id="comparison-title">Head to head</h1>
        <div className="comparison-pair" role="group" aria-label="Players to compare">
          {[left, right].map((player, index) => (
            <label key={index}>
              Player {index + 1}
              <select value={player.steamId} onChange={(event) => select(index, event.target.value)}>
                {players.map((option) => (
                  <option
                    key={option.steamId}
                    value={option.steamId}
                    disabled={option.steamId === (index === 0 ? right.steamId : left.steamId)}
                  >
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </header>

      <div className="view-tabs" role="group" aria-label="Comparison scope">
        <a className="swap-rivals" href={"#compare/" + right.steamId + "/" + left.steamId}>
          ⇄ Swap
        </a>
        <button type="button" aria-pressed={!togetherOnly} onClick={() => setTogetherOnly(false)}>
          Overall
        </button>
        <button type="button" aria-pressed={togetherOnly} onClick={() => setTogetherOnly(true)}>
          Played together
        </button>
      </div>

      {leftData && rightData && (
        <div className="pair-context">
          {shared.length} shared {shared.length === 1 ? "game" : "games"}{" "}
          {shared.length > 0 && (
            <a href={"#review-" + shared[0].id}>
              Latest · {mapName(shared[0].map)} · {matchDate.format(new Date(shared[0].date))} ↗
            </a>
          )}
          <small>Stars mark higher stats · negative values extend left of center</small>
        </div>
      )}
      {togetherOnly ? (
        <TogetherMatches
          key={`${left.steamId}/${right.steamId}`}
          left={left}
          right={right}
          first={first}
          second={second}
        />
      ) : (
        <>
          {pending && (
            <p className="comparison-state" role="status">
              Loading comparison for{" "}
              {[!first.result && left.name, !second.result && right.name].filter(Boolean).join(" and ")}…
            </p>
          )}
          {!pending && (first.result?.error || second.result?.error) && (
            <p role="status">Some stats are unavailable. Retry in Recent form below.</p>
          )}
          <Versus
            key={`versus/${left.steamId}/${right.steamId}`}
            left={left.name}
            right={right.name}
            metrics={[
              ["Premier", leftData?.premier.currentRating, rightData?.premier.currentRating],
              ["Last 5 change", leftData?.premier.ratingChange, rightData?.premier.ratingChange],
              [
                "Last 5 Leetify",
                leftData?.premier.recentRating == null ? null : leftData.premier.recentRating * 100,
                rightData?.premier.recentRating == null ? null : rightData.premier.recentRating * 100,
              ],
            ]}
          />
          <Rivalry key={`rivalry/${left.steamId}/${right.steamId}`} left={left.steamId} right={right.steamId} />
          <section className="comparison-section" aria-labelledby="comparison-form-title">
            <h2 id="comparison-form-title">Recent form</h2>
            <p>Up to five rated Premier matches per player, newest first.</p>
            <div className="comparison-form-grid">
              <RecentForm player={left} {...first} index={0} />
              <RecentForm player={right} {...second} index={1} />
            </div>
          </section>

          <RatingHistory key={`${left.steamId}/${right.steamId}`} comparison={pair} pending={pending} />

          <section className="comparison-section" aria-labelledby="comparison-maps-title">
            <h2 id="comparison-maps-title">Premier map performance</h2>
            <p>Up to 30 scored Premier matches per player. W / D / L are wins, draws and losses.</p>
            {maps.length ? (
              <table className="comparison-maps" aria-labelledby="comparison-maps-title">
                <thead>
                  <tr>
                    <th scope="col">Map</th>
                    <th scope="col">{left.name}</th>
                    <th scope="col">{right.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {maps.map((map) => (
                    <tr key={map.name}>
                      <th scope="row">{mapName(map.name)}</th>
                      <td>
                        <MapPerformance map={map.left} />
                      </td>
                      <td>
                        <MapPerformance map={map.right} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="comparison-state" role="status">
                {pending ? "Loading map stats…" : "No scored Premier matches available."}
              </p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
