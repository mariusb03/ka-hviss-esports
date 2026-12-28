import ScrollRow from "./ScrollRow";
import { useState } from "react";
import { StarIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { players } from "../data/players";
import { mapPhoto, portrait } from "../data/stage";
import { formatDate, mapLabel } from "../data/match-format";
import type { matchesAsTeammates } from "../data/shared-matches";
import "./Versus.css";
type Games = ReturnType<typeof matchesAsTeammates>;
type Pair = [string, number | null | undefined, number | null | undefined];
export function Versus({ left, right, metrics }: { left: string; right: string; metrics: Pair[] }) {
  const comparable = metrics.filter(([, a, b]) => a != null && b != null);
  const first = comparable.filter(([, a, b]) => a! > b!).length;
  const second = comparable.filter(([, a, b]) => b! > a!).length;
  return (
    <section className="versus" aria-label={left + " versus " + right}>
      <div className="versus-art">
        {[left, right].map((name, i) => {
          const p = players.find((p) => p.name.toLowerCase() === name.toLowerCase());
          return (
            <div key={i} data-leading={i === 0 ? first > second : second > first}>
              {p ? (
                <img
                  {...portrait(p)}
                  style={{ ...portrait(p).style, viewTransitionName: "rival-" + p.steamId }}
                  alt=""
                />
              ) : (
                <strong className="opponent-initials">{name.slice(0, 2).toUpperCase()}</strong>
              )}
              <b>{name}</b>
            </div>
          );
        })}
      </div>
      {metrics.map(([label, a, b]) => {
        const floor = /change|leetify/i.test(label) ? -1 : Math.min(0, a ?? 0, b ?? 0);
        const scale = Math.max(Math.abs(a ?? 0), Math.abs(b ?? 0)) || 1;
        return (
          <div className="versus-stat" key={label}>
            {[a, b].map((n, i) => {
              const best = a != null && b != null && a !== b && n === Math.max(a, b);
              return (
                <div key={i}>
                  {n == null ? "—" : Number(n.toFixed(2)).toLocaleString("en-US")}
                  {best && <StarIcon weight="fill" aria-label="Best" />}
                  <span
                    data-signed={floor < 0}
                    title={floor < 0 ? "Center is zero. Negative values extend left." : label}
                  >
                    <i
                      style={{
                        width: (Math.abs(n ?? 0) / scale) * (floor < 0 ? 50 : 100) + "%",
                        ...(floor < 0 ? { marginLeft: 50 + (Math.min(0, n ?? 0) / scale) * 50 + "%" } : {}),
                      }}
                    />
                  </span>
                </div>
              );
            })}
            <b>{label}</b>
          </div>
        );
      })}
      {comparable.length > 0 && (
        <p className="verdict">
          {left} {first}–{second} {right} · categories won ·{" "}
          {first === second ? "Level" : (first > second ? left : right) + " leads"}
        </p>
      )}
    </section>
  );
}
export function MatchRivals({ games, left, right }: { games: Games; left: string; right: string }) {
  const history = games
    .slice(0, 20)
    .reverse()
    .map((g) => ({
      ...g,
      gap:
        g.left.leetify_rating != null && g.right.leetify_rating != null
          ? (g.left.leetify_rating - g.right.leetify_rating) * 100
          : null,
    }));
  const max = Math.max(1, ...history.map((h) => Math.abs(h.gap ?? 0)));
  const [choice, choose] = useState("");
  const game = games.find((g) => g.id === choice) ?? games[0];
  if (!game) return null;
  const a = game.left,
    b = game.right;
  return (
    <div className="rivals">
      <ScrollRow subject="shared matches" className="rivals-picker" aria-label="Select shared match" role="group">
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
      </ScrollRow>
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
        <figure className="rival-history">
          <figcaption>
            Leetify gap · {left} above, {right} below · oldest first
          </figcaption>
          <div>
            {history.map((h) => (
              <button
                key={h.id}
                onClick={() => choose(h.id)}
                title={mapLabel(h.map) + " · " + formatDate(h.date) + " · " + (h.gap?.toFixed(2) ?? "No rating")}
                aria-pressed={game.id === h.id}
              >
                <i
                  style={{
                    height: (Math.abs(h.gap ?? 0) * 48) / max + "%",
                    top: (h.gap ?? 0) > 0 ? "auto" : "50%",
                    bottom: (h.gap ?? 0) > 0 ? "50%" : "auto",
                    background:
                      h.gap == null ? "transparent" : h.gap > 0 ? "var(--accent)" : "var(--color-warning)",
                  }}
                />
              </button>
            ))}
          </div>
        </figure>
        <a className="nupix-action" href={"#review-" + game.id}>
          Open match review <ArrowRightIcon weight="bold" />
        </a>
      </div>
    </div>
  );
}
