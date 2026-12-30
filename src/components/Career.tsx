import ScrollRow from "./ScrollRow";
import { Academy } from "./Academy";
import { useState } from "react";
import Nemesis from "./Nemesis";
import competition from "virtual:nupix-replay-competition";
import { members, mean, performance, progress, ranks, row, won, rate } from "../data/hub";
import { players } from "../data/players";
import { form, veto } from "../data/career";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { mapPhoto } from "../data/stage";
import { formatMapName as label } from "../data/match-format";
import { useResource } from "../data/use-resource";
import { loadTeamHistory } from "../data/team-history";
function name(id: string) {
  return players.find((p) => p.steamId === id)?.name ?? "Nupix";
}
function Export({ title, lines }: { title: string; lines: string[] }) {
  return (
    <button
      onClick={() => {
        const canvas = document.createElement("canvas");
        canvas.width = 1200;
        canvas.height = 675;
        const ctx = canvas.getContext("2d")!;
        const wash = ctx.createLinearGradient(0, 0, 1200, 650);
        wash.addColorStop(0, "#102e44");
        wash.addColorStop(1, "#041017");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, 1200, 675);
        ctx.fillStyle = "#ffb777";
        ctx.font = "bold 28px sans-serif";
        ctx.fillText("NUPIX   /   COUNTER-STRIKE 2", 65, 75);
        ctx.fillStyle = "#9decff";
        ctx.font = "italic 900 78px sans-serif";
        ctx.fillText(title, 65, 190, 1070);
        ctx.fillStyle = "white";
        ctx.font = "bold 34px sans-serif";
        lines.slice(0, 7).forEach((s, i) => ctx.fillText(s, 65, 266 + i * 54, 1070));
        const a = document.createElement("a");
        a.download = "Nupix.png";
        a.href = canvas.toDataURL();
        a.click();
      }}
    >
      Download card ↓
    </button>
  );
}
export function Career({ games, id, earned }: { games: Game[]; id: string; earned: string[] }) {
  const { played, ratings, avg } = form(games, id);
  const { spread } = form(played.slice(0, 20), id);
  const {
    demos,
    opening,
    losses,
    clutches,
    attempts,
    avg: adr,
  } = performance(played.slice(0, 20), id, competition);
  const best = ratings.toSorted((a, b) => b.v - a.v)[0];
  const { level, xp, title: rank, nextRank } = progress(played, id);
  const [month, select] = useState("");
  const months = [...new Set(played.map((g) => g.finishedAt.slice(0, 7)))];
  const period = month || months[0];
  const saved = "nupix:badge:" + id;
  const [badge, pin] = useState(() => {
    try {
      return localStorage.getItem(saved);
    } catch {
      return null;
    }
  });
  const [failed, warn] = useState(false);
  const title = badge && earned.includes(badge) ? badge : rank;
  const partners = players
    .filter((p) => p.steamId !== id)
    .map((p) => ({
      p,
      n: played.filter((g) => {
        const a = row(g, p.steamId);
        return a?.initial_team_number && a.initial_team_number === row(g, id)?.initial_team_number;
      }).length,
    }))
    .sort((a, b) => b.n - a.n);
  const recent = played.slice(0, 20);
  const survive = mean(recent.flatMap((g) => row(g, id)?.rounds_survived_percentage ?? []));
  const assists = mean(recent.flatMap((g) => row(g, id)?.flash_assist ?? []));
  const role =
    recent.length < 3
      ? "Finding form"
      : clutches >= 2 && clutches >= attempts * 0.4
        ? "Clutcher"
        : opening + losses >= demos.length * 4 && demos.length >= 3
          ? "Entry"
          : (assists ?? 0) >= 1.5
            ? "Support"
            : survive != null && (survive <= 1 ? survive * 100 : survive) >= 45
              ? "Survivor"
              : (spread ?? 0) >= 5
                ? "Wildcard"
                : "All-rounder";
  if (!played.length) return null;
  return (
    <section className="career">
      <small>
        Level {level} · {title} · {xp} XP
      </small>
      <h3>{role}</h3>
      <div className="level-track">
        <progress aria-label="Level progress" max={100} value={xp % 100} />
        <small>
          {100 - (xp % 100)} XP to level {level + 1}
          {nextRank && " · " + nextRank[1] + " at level " + nextRank[0]}
        </small>
      </div>
      <Academy key={id} games={played} id={id} />
      <Nemesis games={played} id={id} />
      <p>
        Based on {recent.length} recent games · {demos.length} demos · {opening} opening wins · {clutches} clutch
        wins · {adr?.toFixed(1) ?? "—"} ADR
      </p>
      <div className="pills">
        {best && (
          <a href={"#review-" + best.g.id}>
            Peak Leetify {best.v.toFixed(2)} · {label(best.g.map)} ↗
          </a>
        )}
        {partners[0]?.n > 0 && (
          <a href={"#compare/" + id + "/" + partners[0].p.steamId}>
            Most played with {partners[0].p.name} ×{partners[0].n}
          </a>
        )}
        <Export
          title={name(id)}
          lines={[
            role + "  /  " + title,
            played.length + " team matches · " + rate(played) + " scored",
            "Mean Leetify " + (avg?.toFixed(2) ?? "—"),
            "Recent ADR " + (adr?.toFixed(1) ?? "—"),
            "Level " + level + " · " + xp + " XP",
          ]}
        />
      </div>
      <details>
        <summary>Customize title & view levels</summary>
        <label>
          Featured title · this browser{" "}
          <select
            value={badge ?? ""}
            onChange={(e) => {
              pin(e.target.value);
              try {
                localStorage.setItem(saved, e.target.value);
              } catch {
                warn(true);
              }
            }}
          >
            <option value="">
              {rank} · Level {level}
            </option>
            {earned.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {failed && " Session only"}
        <p>10 XP per game · 10 per win · 2 per MVP</p>
        <div className="rank-list">
          {ranks.map(([n, label]) => (
            <span key={n}>
              {level >= n ? "✓ " : ""}Lv {n} · {label}
            </span>
          ))}
        </div>
      </details>
      <details>
        <summary>Career timeline & map mastery</summary>
        <p>
          First recorded · {played.at(-1)?.finishedAt.slice(0, 10)} · Most recent ·{" "}
          {played[0].finishedAt.slice(0, 10)}
        </p>
        <select aria-label="Career month" value={period} onChange={(e) => select(e.target.value)}>
          {months.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <div className="calendar">
          {Array.from(
            { length: new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0)).getUTCDate() },
            (_, i) => {
              const list = played.filter((g) =>
                g.finishedAt.startsWith(period + "-" + String(i + 1).padStart(2, "0")),
              );
              return list.length ? (
                <a key={i} title={rate(list)} href={"#review-" + list[0].id}>
                  {i + 1}
                  <small>
                    {list.filter(won).length}/{list.length} W
                  </small>
                </a>
              ) : (
                <span key={i}>{i + 1}</span>
              );
            },
          )}
        </div>
        <p>UTC · Select a day for its latest match. Mastery levels increase every five recorded wins.</p>
        {[...new Set(played.map((g) => g.map))].map((map) => {
          const list = played.filter((g) => g.map === map);
          return (
            <p key={map ?? "unknown"}>
              {label(map)} · Lv {1 + Math.floor(list.filter(won).length / 5)} · {rate(list)} games
            </p>
          );
        })}
      </details>
    </section>
  );
}
export function Draft({
  games,
  maps,
  map,
  pick,
}: {
  games: Game[];
  maps: string[];
  map: string;
  pick: (m: string) => void;
}) {
  const [team, set] = useState<string[]>(() =>
    [
      ...new Set(
        new URLSearchParams(location.hash.split("?")[1])
          .get("five")
          ?.split(",")
          .filter((id) => players.some((p) => p.steamId === id)),
      ),
    ].slice(0, 5),
  );
  const [startOpen] = useState(team.length === 5);
  const order = veto(games, team, maps).filter((v) => v.n);
  const stars = players
    .flatMap((p) => {
      const values = games.filter((g) => g.map === map).flatMap((g) => row(g, p.steamId)?.leetify_rating ?? []);
      return values.length >= 3 ? [{ p, avg: mean(values)! * 100, n: values.length }] : [];
    })
    .sort((a, b) => b.avg - a.avg);
  return (
    <div className="career">
      <ScrollRow subject="maps" className="map-shelf">
        {maps.map((m) => (
          <button
            key={m}
            aria-pressed={m === map}
            onClick={() => pick(m)}
            style={{ backgroundImage: "linear-gradient(transparent,#02101afa),url(" + mapPhoto(m) + ")" }}
          >
            {label(m)}
          </button>
        ))}
      </ScrollRow>
      {stars[0] && (
        <p>
          Top mean Leetify · {stars[0].p.name} {stars[0].avg.toFixed(2)} across {stars[0].n} games · minimum 3
        </p>
      )}
      <a href={"#hub?tab=maps&map=" + encodeURIComponent(map)}>Explore deaths & plant sites ↗</a>
      <details open={startOpen}>
        <summary>Simulate a veto · {team.length}/5</summary>
        <div className="pills">
          {players.map((p) => (
            <button
              key={p.steamId}
              disabled={team.length === 5 && !team.includes(p.steamId)}
              aria-pressed={team.includes(p.steamId)}
              onClick={() =>
                set(team.includes(p.steamId) ? team.filter((v) => v !== p.steamId) : [...team, p.steamId])
              }
            >
              {p.name}
            </button>
          ))}
        </div>
        {team.length === 5 && (
          <>
            <p>
              Recent results and larger lineups carry more weight. Scores start at two wins and two losses. Only
              maps with shared results are ranked.
            </p>
            {order.length < 2
              ? "Too few maps to recommend a veto."
              : order.map(({ map: m, score, n, full }, i) => (
                  <p key={m}>
                    {i === 0 ? "Pick" : i === order.length - 1 ? "Ban" : "#" + (i + 1)} · {label(m)} ·{" "}
                    {Math.round(score * 100)} points · {n} matches ({full} full five) ·{" "}
                    {full >= 5 ? "Stronger sample" : "Low confidence"}
                  </p>
                ))}
          </>
        )}
      </details>
    </div>
  );
}
export function Rivalry({ left, right }: { left: string; right: string }) {
  const { data } = useResource(loadTeamHistory);
  const pair = [left, right].map((id) => form(data?.matches ?? [], id));
  const axis = pair.map(({ played }, index) =>
    (["dpr", "total_kills", "flash_assist", "mvps", "trade_kills_succeed"] as const).map((k) =>
      mean(
        played.flatMap((g) => {
          const p = members(g).find((p) => p.steam64_id === (index === 0 ? left : right));
          const n = p?.[k];
          return n ?? [];
        }),
      ),
    ),
  );
  const names = ["ADR", "Kills", "Flash assists", "MVPs", "Trades"];
  if (!data || data.incomplete || pair.some((p) => !p.played.length)) return null;
  const close = Math.abs((pair[0].avg ?? 0) - (pair[1].avg ?? 0)) < 1;
  const lines = pair.map(({ ratings, spread }, i) => {
    const sorted = ratings.map((x) => x.v).sort((a, b) => a - b);
    return (
      name(i ? right : left) +
      " · Low " +
      (sorted[0]?.toFixed(2) ?? "—") +
      " · Peak " +
      (sorted.at(-1)?.toFixed(2) ?? "—") +
      " · Spread " +
      (spread?.toFixed(2) ?? "—")
    );
  });
  const point = (i: number, r: number) =>
    [110 + Math.sin((i * 2 * Math.PI) / 5) * r, 110 - Math.cos((i * 2 * Math.PI) / 5) * r].join(",");
  return (
    <details className="career">
      <summary>{close ? "Photo finish" : "Chasing the crown"} · Career comparison</summary>
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      <p>
        Leetify range · smaller standard deviation means steadier form. Each spoke compares career averages against
        the larger of the pair.
      </p>
      <svg viewBox="0 0 220 220" width="210" role="img" aria-label="Career comparison clockwise from top">
        <g fill="none" stroke="#376079">
          {[25, 50, 75, 100].map((r) => (
            <polygon key={r} points={names.map((_, i) => point(i, r)).join(" ")} />
          ))}
        </g>
        {axis.map((values, n) => (
          <polygon
            key={n}
            stroke={n ? "#ffac69" : "#93f0ff"}
            strokeWidth="3"
            fill={n ? "#ffac6933" : "#93f0ff33"}
            points={values
              .map((v, i) => point(i, (100 * (v ?? 0)) / Math.max(0.01, axis[0][i] ?? 0, axis[1][i] ?? 0)))
              .join(" ")}
          />
        ))}
      </svg>
      {names.map((n, i) => (
        <p key={n}>
          {n} · {axis[0][i]?.toFixed(1) ?? "—"} / {axis[1][i]?.toFixed(1) ?? "—"}
        </p>
      ))}
      <Export
        title={name(left) + " vs " + name(right)}
        lines={[
          ...lines,
          ...names.map(
            (n, i) => n + " · " + (axis[0][i]?.toFixed(1) ?? "—") + " / " + (axis[1][i]?.toFixed(1) ?? "—"),
          ),
        ]}
      />
    </details>
  );
}
