import { identity } from "../data/identity";
import { PlayerEvidence } from "./PlayerEvidence";
import { portrait } from "../data/stage";
import competition from "virtual:nupix-replay-competition";
import { performance as form, ids, mean } from "../data/hub";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import { useState } from "react";
import { formatExtraStat as count, lookupReplayRow } from "../data/extra-match-stats";
import { formatMetric, formatLeetifyRating } from "../data/match-format";
import type { ScoreboardPlayer } from "../data/match-scoreboard";
import { MatchMatrix } from "../features/match-details";
import { players } from "../data/players";
import type { ReplayPlayerStats, Round } from "../replay/review";
const roster = new Map(players.map((player) => [player.steamId, player]));
function Baseline({ player, matchId }: { player: ScoreboardPlayer; matchId: string }) {
  const { data } = useResource(loadTeamHistory);
  const game = data?.matches.find((g) => ids(g).includes(matchId));
  if (!data || data.incomplete || !game) return <small>Personal baseline unavailable</small>;
  const { records } = form(
    data.matches.filter((g) => g.finishedAt < game.finishedAt),
    player.steam64_id,
    competition,
  );
  const latest = records.slice(0, 20);
  if (latest.length < 3) return <small>Baseline unavailable · {latest.length} of 3 prior games</small>;
  const kast = (k?: { credited: number; rounds: number }) =>
    k?.rounds ? (100 * k.credited) / k.rounds : undefined;
  const diff = (label: string, value: number | undefined | null, values: number[], unit = "") => {
    if (value == null || values.length < 3) return null;
    const delta = value - mean(values)!;
    return (
      <p>
        {label} · {value.toFixed(1)}
        {unit} · {delta > 0 ? "+" : ""}
        {delta.toFixed(1)}
        {unit === "%" ? " pp" : ""} vs {values.length} prior games
      </p>
    );
  };
  const changes = [
    diff(
      "ADR",
      player.dpr,
      latest.flatMap((r) => r.p.dpr ?? []),
    ),
    diff(
      "KAST",
      kast(player.competition?.kast),
      latest.flatMap((r) => kast(r.demo?.kast) ?? []),
      "%",
    ),
    diff(
      "Opening wins",
      player.competition?.openingWins,
      latest.flatMap((r) => r.demo?.openingWins ?? []),
    ),
  ].filter(Boolean);
  return (
    <div key={player.steam64_id} className="player-baseline">
      <small>Personal baseline · last {latest.length} appearances · minimum 3 samples</small>
      {changes[0] ?? <p>Not enough comparable stats yet</p>}
      {changes.length > 1 && (
        <details>
          <summary>More comparisons</summary>
          {changes[1]}
          {changes[2]}
        </details>
      )}
    </div>
  );
}
export default function MatchReviewPlayer({
  rounds,
  matchId,
  teams,
  replayStats,
  recovered,
  initialPlayer,
}: {
  rounds?: Round[];
  matchId: string;
  teams: { ranked: boolean; name: string; rows: ScoreboardPlayer[] }[];
  replayStats?: ReplayPlayerStats[];
  recovered: ReadonlySet<string>;
  initialPlayer?: string;
}) {
  const [selected, setSelected] = useState(() => initialPlayer ?? identity()?.steamId ?? "");
  const field = teams.flatMap((team) => team.rows);
  const player = field.find((row) => row.steam64_id === selected) ?? field[0];
  if (!player)
    return (
      <div className="match-review__message">
        <p>Match details aren’t available for this match yet.</p>
      </div>
    );

  const member = roster.get(player.steam64_id);
  const reviewed = lookupReplayRow(player, competition[matchId]);
  const fromDemo = recovered.has(player.steam64_id);

  return (
    <section className="match-review__panel" aria-labelledby="player-stats-title">
      <header className="match-review__section-heading">
        <h2 id="player-stats-title">Match details</h2>
        <small>Select a name for player details</small>
      </header>
      <MatchMatrix teams={teams} replayStats={replayStats} selected={player.steam64_id} choose={setSelected} />
      <p className="match-review__legend">
        ★ Best on team among available readings. — means the stat is unavailable. Opening duels and clutches come
        from the CS2 demo when its round data can be verified.
      </p>
      <div key={player.steam64_id} className="match-performer" id="player-breakdown" tabIndex={-1}>
        {member ? (
          <img {...portrait(member)} alt="" />
        ) : (
          <strong aria-hidden="true">{Array.from(player.name).slice(0, 2).join("").toUpperCase()}</strong>
        )}
        <div>
          <small>{fromDemo ? "CS2 demo" : "Leetify"} · Match performance</small>
          <h3>{player.name}</h3>
          {member && <a href={`#player/${member.steamId}`}>Full player profile ↗</a>}
        </div>
        <dl>
          <div>
            <dt>K / D / A</dt>
            <dd>
              {[player.total_kills, player.total_deaths, player.total_assists].map((v) => count(v)).join(" / ")}
            </dd>
          </div>
          <div>
            <dt title="Average damage per round">ADR</dt>
            <dd>{formatMetric(player.dpr)}</dd>
          </div>
          <div>
            <dt>Leetify rating</dt>
            <dd>{formatLeetifyRating(player.leetify_rating)}</dd>
          </div>
          <div>
            <dt>MVPs</dt>
            <dd>{count(player.mvps)}</dd>
          </div>
        </dl>
      </div>
      {member && <Baseline player={player} matchId={matchId} />}
      {player.form_matches ? (
        <small>Form compares the previous {player.form_matches} matches in this mode.</small>
      ) : null}

      {reviewed && rounds && <PlayerEvidence player={reviewed} rounds={rounds} matchId={matchId} />}
    </section>
  );
}
