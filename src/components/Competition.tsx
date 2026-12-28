import { CrownIcon } from "@phosphor-icons/react";
import { formatExtraStat, type ExtraMetric, type StatLeader } from "../data/extra-match-stats";
import { portrait } from "../data/stage";
import { players } from "../data/players";
import type { ReviewRound } from "../data/match-review";
import "./Competition.css";
export function Momentum({ rounds, base }: { rounds: ReviewRound[]; base: string }) {
  if (!rounds.length || rounds.some((r) => !r.winner)) return null;
  const scores = rounds.reduce<number[]>(
    (list, r) => [...list, (list.at(-1) ?? 0) + (r.winner === "main" ? 1 : -1)],
    [],
  );
  const limit = Math.max(1, ...scores.map(Math.abs));
  return (
    <figure className="momentum">
      <figcaption>Round lead · Nupix above, opponents below. Select a bar to replay.</figcaption>
      <svg viewBox="0 0 600 70" role="group" aria-label={"Round leads " + scores.join(", ")}>
        <path d="M0 35H600" stroke="var(--muted)" strokeDasharray="4 4" />
        {scores.map((n, i) => (
          <a
            key={i}
            href={base + "/rounds/" + rounds[i].number}
            aria-label={
              "Watch round " +
              rounds[i].number +
              " · " +
              (n === 0 ? "tied" : (n > 0 ? "Nupix" : "Opponents") + " lead by " + Math.abs(n))
            }
          >
            <rect fill="transparent" x={(i * 600) / scores.length} width={600 / scores.length} height="70" />
            <rect
              x={(i * 600) / scores.length + 1}
              y={35 - (Math.max(0, n) * 32) / limit}
              width={600 / scores.length - 2}
              height={Math.max(2, (Math.abs(n) * 32) / limit)}
              fill={n > 0 ? "var(--accent)" : n < 0 ? "var(--color-warning)" : "var(--muted)"}
            >
              <title>
                Round {rounds[i].number} · {n}
              </title>
            </rect>
          </a>
        ))}
      </svg>
    </figure>
  );
}
export function Podium({
  rows,
  previous,
  fresh,
  metric,
}: {
  rows: StatLeader[];
  previous: StatLeader[];
  fresh?: boolean;
  metric: ExtraMetric;
}) {
  const leader = rows[0];
  if (!leader || leader.value <= 0) return null;
  return (
    <div className="podium" data-fresh={fresh}>
      {rows.slice(0, 3).map((row) => {
        const member = players.find((p) => p.steamId === row.id);
        const before = previous.find((v) => v.id === row.id)?.rank;
        const move = before == null ? 0 : before - row.rank;
        const gap = Math.abs(row.value - leader.value);
        return (
          <a key={row.id} data-moved={!!move} data-rank={row.rank} href={"#player/" + row.id}>
            {row.rank === 1 && <CrownIcon weight="fill" />}
            {member && (
              <span className="podium-photo">
                <img {...portrait(member)} loading="lazy" alt="" />
              </span>
            )}
            <b>{row.name}</b>
            <strong>{formatExtraStat(row.value, metric.unit)}</strong>
            <small>
              #{row.rank} {move !== 0 && (move > 0 ? "↑" + move : "↓" + Math.abs(move))}
            </small>
            <small>
              {row.matches} {row.matches === 1 ? "game" : "games"}
            </small>
            <small>{gap ? formatExtraStat(gap, metric.unit) + " behind" : "Leader"}</small>
          </a>
        );
      })}
    </div>
  );
}
