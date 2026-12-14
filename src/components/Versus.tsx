import { useState } from "react";
import { StarIcon, ArrowRightIcon, UserIcon } from "@phosphor-icons/react";
import { players } from "../data/players";
import { mapPhoto, portrait } from "../data/stage";
import { formatDate, mapLabel } from "../data/match-format";
import type { matchesAsTeammates } from "../data/shared-matches";
import "./Versus.css";
type Games = ReturnType<typeof matchesAsTeammates>;
type Pair = [string, number | null | undefined, number | null | undefined];
export function Versus({ left, right, metrics }: { left: string; right: string; metrics: Pair[] }) {
  return (
    <section className="versus" aria-label={left + " versus " + right}>
      <div className="versus-art">
        {[left, right].map((name, i) => {
          const p = players.find((p) => p.name.toLowerCase() === name.toLowerCase());
          return (
            <div key={i}>
              {p ? <img src={portrait(p)} alt="" /> : <UserIcon weight="fill" />}
              <b>{name}</b>
            </div>
          );
        })}
      </div>
      {metrics.map(([label, a, b]) => {
        const floor = Math.min(0, a ?? 0, b ?? 0);
        const scale = Math.max(0, a ?? 0, b ?? 0) - floor || 1;
        return (
          <div className="versus-stat" key={label}>
            {[a, b].map((n, i) => {
              const best = a != null && b != null && a !== b && n === Math.max(a, b);
              return (
                <div key={i}>
                  {n == null ? "—" : Number(n.toFixed(2)).toLocaleString("en-US")}
                  {best && <StarIcon weight="fill" aria-label="Best" />}
                  <span>
                    <i style={{ width: (((n ?? floor) - floor) / scale) * 100 + "%" }} />
                  </span>
                </div>
              );
            })}
            <b>{label}</b>
          </div>
        );
      })}
    </section>
  );
}
export function MatchRivals({ games, left, right }: { games: Games; left: string; right: string }) {
  const [choice, choose] = useState("");
  const game = games.find((g) => g.id === choice) ?? games[0];
  if (!game) return null;
  const a = game.left,
    b = game.right;
  return (
    <div className="rivals">
      <div className="rivals-picker" aria-label="Select shared match" role="group">
        {games.map((g) => (
          <button type="button" key={g.id} aria-pressed={game.id === g.id} onClick={() => choose(g.id)}>
            <img alt="" src={mapPhoto(g.map)} loading="lazy" />
            <span>
              {mapLabel(g.map)}
              <small>{formatDate(g.date)}</small>
            </span>
            {g.score && (
              <b>
                {g.score.own}–{g.score.opponent}
              </b>
            )}
          </button>
        ))}
      </div>
      <div>
        <Versus
          key={game.id}
          left={left}
          right={right}
          metrics={[
            [
              "Leetify",
              a.leetify_rating == null ? null : a.leetify_rating * 100,
              b.leetify_rating == null ? null : b.leetify_rating * 100,
            ],
            ["Kills", a.total_kills, b.total_kills],
            ["Assists", a.total_assists, b.total_assists],
            ["ADR", a.dpr, b.dpr],
            ["K/D", a.kd_ratio, b.kd_ratio],
          ]}
        />
        <a className="nupix-action" href={"#review-" + game.id}>
          Open match review <ArrowRightIcon weight="bold" />
        </a>
      </div>
    </div>
  );
}
