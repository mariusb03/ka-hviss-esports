import { PlayerEvidence } from "./PlayerEvidence";
import { portrait } from "../data/stage";
import competition from "virtual:nupix-replay-competition";
import { performance as form, ids, mean } from "../data/hub";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import { useState } from "react";
import {
  formatExtraStat,
  lookupReplayRow,
  teamplayMetrics,
  utilityMetrics,
  type ExtraMetric,
  type StatRow,
} from "../data/extra-match-stats";
import { formatCsRating, formatLeetifyRating, formatMetric, formatRatingChange } from "../data/match-format";
import type { ScoreboardPlayer } from "../data/match-scoreboard";
import { players } from "../data/players";
import type { ReplayPlayerStats, Round } from "../replay/review";
import MatchPlayerButtons from "./MatchPlayerButtons";

const roster = new Map(players.map((player) => [player.steamId, player]));
type Stat = [label: string, value: string];
const percent = (value?: number | null) => formatExtraStat(value, "percent");
const count = (value?: number | null) => formatExtraStat(value);

function extraStats(metrics: ExtraMetric[], row: StatRow): Stat[] {
  return metrics.map((metric) => [
    metric.label,
    formatExtraStat(metric.read(row) ?? metric.fallback?.(row.feed), metric.unit),
  ]);
}

function StatGroup({ title, stats }: { title: string; stats: Stat[] }) {
  return (
    <section className="match-review__stat-group">
      <h3>{title}</h3>
      <dl>
        {stats.map(([label, value]) => (
          <div key={label} className={value === "—" ? "no-reading" : undefined}>
            {/^\d+(\.\d+)?%$/.test(value) && (
              <i
                className="stat-fill"
                aria-hidden="true"
                style={{ width: Math.min(100, parseFloat(value)) + "%" }}
              />
            )}
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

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
  oriented,
  main,
  opponent,
  replayStats,
  recovered,
  initialPlayer,
}: {
  rounds?: Round[];
  matchId: string;
  oriented: boolean;
  main: ScoreboardPlayer[];
  opponent: ScoreboardPlayer[];
  replayStats?: ReplayPlayerStats[];
  recovered: ReadonlySet<string>;
  initialPlayer?: string;
}) {
  const [selected, setSelected] = useState(initialPlayer ?? "");
  const player = [...main, ...opponent].find((row) => row.steam64_id === selected) ?? main[0] ?? opponent[0];
  if (!player)
    return (
      <div className="match-review__message">
        <p>Player stats aren’t available for this match yet.</p>
      </div>
    );

  const member = roster.get(player.steam64_id);
  const reviewed = lookupReplayRow(player, competition[matchId]);
  const row = { feed: player, replay: lookupReplayRow(player, replayStats) };
  const fromDemo = recovered.has(player.steam64_id);
  const rosterOptions = [...main, ...opponent].filter((item) => roster.has(item.steam64_id));
  const options = (rows: ScoreboardPlayer[]) =>
    rows.map((item) => ({
      id: item.steam64_id,
      name: item.name,
      image: roster.get(item.steam64_id)?.image,
    }));
  return (
    <section className="match-review__panel" aria-labelledby="player-stats-title">
      <header className="match-review__section-heading">
        <h2 id="player-stats-title">Player stats</h2>
      </header>
      <div className="sticky-players">
        <MatchPlayerButtons
          selected={player.steam64_id}
          onSelect={setSelected}
          groups={[
            { label: "Nupix players", options: options(rosterOptions) },
            {
              label: oriented ? "Other teammates" : "Other players",
              options: options(main.filter((item) => !roster.has(item.steam64_id))),
            },
            { label: "Opponents", options: options(opponent.filter((item) => !roster.has(item.steam64_id))) },
          ]}
        />
      </div>

      <div key={player.steam64_id} className="match-performer">
        {member ? (
          <img {...portrait(member)} alt="" />
        ) : (
          <strong aria-hidden="true">{player.name.slice(0, 2).toUpperCase()}</strong>
        )}
        <div>
          <small>{fromDemo ? "CS2 demo" : "Leetify"} · Match performance</small>
          <h3>{player.name}</h3>
          {member && <a href={`#player/${member.steamId}`}>Full player profile ↗</a>}
        </div>
        <dl>
          <div>
            <dt>K / D / A</dt>
            <dd>{[player.total_kills, player.total_deaths, player.total_assists].map(count).join(" / ")}</dd>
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
      <div className="match-review__stat-grid">
        <StatGroup
          title="Performance"
          stats={[
            ["K/D ratio", formatMetric(player.kd_ratio, 2)],
            ["Total damage", count(player.total_damage)],
            ["Rounds survived", percent(player.rounds_survived_percentage)],
            ["3 / 4 / 5-kill rounds", [player.multi3k, player.multi4k, player.multi5k].map(count).join(" / ")],
            ["Personal form", formatLeetifyRating(player.form_delta)],
            ["CT rating", formatLeetifyRating(player.ct_leetify_rating)],
            ["T rating", formatLeetifyRating(player.t_leetify_rating)],
            ["Premier rating after match", formatCsRating(player.cs_rating_after)],
            ["Premier rating change", formatRatingChange(player.cs_rating_change)],
          ]}
        />
        <div className="match-review__stat-stack">
          <StatGroup
            title="Aim"
            stats={[
              ["Accuracy", percent(player.accuracy)],
              ["Accuracy on spotted enemies", percent(player.accuracy_enemy_spotted)],
              ["Spray accuracy", percent(player.spray_accuracy)],
              ["Good counter-strafes", percent(player.counter_strafing_shots_good_ratio)],
              [
                "Time to damage",
                formatExtraStat(
                  player.reaction_time && player.reaction_time > 0 ? player.reaction_time : undefined,
                  "ms",
                ),
              ],
              ["Headshot kills", count(player.total_hs_kills)],
              ["Pre-aim error", formatMetric(player.preaim, 1, "°")],
            ]}
          />
          <StatGroup
            title="Opening duels & clutches"
            stats={[
              ["Opening duels won", count(player.competition?.openingWins)],
              ["Opening duels lost", count(player.competition?.openingLosses)],
              ["Clutch wins", count(player.competition?.clutchWins)],
            ]}
          />
        </div>
        <StatGroup
          title="Utility"
          stats={[
            ["Flash assists", count(player.flash_assist)],
            ["Flashes leading to a kill", count(player.flashbang_leading_to_kill)],
            ["Avg. enemy flash duration", formatMetric(player.flashbang_hit_foe_avg_duration, 2, " s")],
            ["Avg. HE damage to enemies", formatMetric(player.he_foes_damage_avg)],
            ...extraStats(
              utilityMetrics.filter(
                (metric) => !["headshot-kills", "spray-accuracy", "time-to-damage", "mvps"].includes(metric.id),
              ),
              row,
            ),
          ]}
        />
        <StatGroup
          title="Teamplay & incidents"
          stats={[
            ["Trade kill opportunities", count(player.trade_kill_opportunities)],
            ...extraStats(
              teamplayMetrics.filter((metric) => metric.id !== "flash-assists"),
              row,
            ),
          ]}
        />
      </div>
      <p className="match-review__legend">
        — means the stat is unavailable. Opening duels and clutches come from the CS2 demo when its round data can
        be verified.
      </p>
    </section>
  );
}
