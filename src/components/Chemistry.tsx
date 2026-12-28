import { portrait } from "../data/stage";
import ScrollRow from "./ScrollRow";
import { Five } from "./Academy";
import { useMatchFeed } from "../data/feeds";
import damage from "virtual:nupix-replay-stats";
import { lookupReplayRow } from "../data/extra-match-stats";
import { ids, won } from "../data/hub";
import { useState } from "react";
import { players, type Player } from "../data/players";
import { groups, performance, row, rate, pct, mean } from "../data/hub";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import competition from "virtual:nupix-replay-competition";
import { formatMapName as mapLabel } from "../data/match-format";
export default function Chemistry({ games, player }: { games: Game[]; player: Player }) {
  const [map, set] = useState("");
  const [selected, pick] = useState("");
  const id = player.steamId,
    filtered = games.filter((g) => !map || g.map === map);
  const duos = groups(filtered, 2),
    full = groups(filtered, 5);
  const best = duos.find((d) => d.list.length >= 5 && d.key.split("/").includes(id));
  const suggested = best?.key.split("/").find((k) => k !== id);
  const partner =
    players.find((p) => p.steamId === (selected || suggested) && p.steamId !== id) ??
    players.find((p) => p.steamId !== id)!;
  const pair = (a: string, b: string) => duos.find((d) => d.key === [a, b].sort().join("/"))?.list ?? [];
  const withP = pair(id, partner.steamId),
    without = filtered.filter((g) => row(g, id) && !row(g, partner.steamId));
  const stats = performance(filtered, id, competition);
  const back = performance(withP, partner.steamId, competition);
  function covers(p: typeof stats, other: string) {
    const trades = p.records.flatMap(
      (r) => r.demo?.exchanges?.filter((t) => t.victim === row(r.g, other)?.name) ?? [],
    );
    return trades.length
      ? trades.reduce((n, t) => n + t.avenged, 0) + " / " + trades.reduce((n, t) => n + t.chances, 0)
      : "—";
  }
  const friendly = withP.flatMap((g) => {
    const demo = ids(g).find((k) => damage[k]);
    if (!demo) return [];
    const stat = lookupReplayRow(row(g, id)!, damage[demo]);
    if (!stat || (!stat.damageByTeammate && stat.teamDamage)) return [];
    return [stat.damageByTeammate?.find((d) => d.name === row(g, partner.steamId)?.name)?.damage ?? 0];
  });
  const feed = useMatchFeed(true);
  const ratings = stats.records.flatMap(({ g, p }) => {
    const value =
      p.leetify_rating ??
      feed.data?.find((m) => ids(g).includes(m.id))?.stats.find((v) => v.steam64_id === id)?.leetify_rating;
    return value == null ? [] : [value * 100];
  });
  const impact = mean(ratings);
  const metrics = [
    ["Impact · Leetify · " + ratings.length + " rated", impact?.toFixed(2)],
    ["Close games · ≤2 rounds", rate(stats.close)],
    ["ADR spread · lower is steadier", stats.sd?.toFixed(1)],
    [
      "Opening duels",
      pct(stats.opening, stats.opening + stats.losses) + " · " + stats.opening + "W " + stats.losses + "L",
    ],
    ["Last alive · wins / attempts", stats.clutches + " / " + stats.attempts],
    ["Kills per $1k spent", stats.spent ? ((stats.kills * 1000) / stats.spent).toFixed(2) : undefined],
    ["CT rounds won", pct(...stats.ct) + " · " + stats.ct[1]],
    ["T rounds won", pct(...stats.t) + " · " + stats.t[1]],
    [
      "Trades within 5s",
      pct(
        stats.trades.reduce((n, t) => n + t.avenged, 0),
        stats.trades.reduce((n, t) => n + t.chances, 0),
      ),
    ],
  ];
  return (
    <>
      <label>
        Map{" "}
        <select value={map} onChange={(e) => set(e.target.value)}>
          <option value="">All maps</option>
          {[...new Set(games.flatMap((g) => (g.map ? [g.map] : [])))].map((m) => (
            <option value={m} key={m}>
              {mapLabel(m)}
            </option>
          ))}
        </select>
      </label>
      <div className="duo-lead" key={id + partner.steamId}>
        <span>
          <img {...portrait(player)} alt={player.name} />
          <img {...portrait(partner)} alt={partner.name} />
        </span>
        <div>
          <small>
            {partner.steamId === suggested
              ? "Top partnership · 5+ games · adjusted for sample size"
              : withP.length < 5
                ? "Small sample · under 5 games"
                : "Selected duo"}
          </small>
          <h3>
            {player.name} + {partner.name}
          </h3>
          {rate(withP)} · {withP.length} shared games ·{" "}
          <a href={"#compare/" + id + "/" + partner.steamId}>Compare ↗</a>
        </div>
      </div>
      <details className="hub-card">
        <summary>All pairings · win rate and games</summary>
        <ScrollRow subject="team matrix" className="hub-matrix">
          <table>
            <thead>
              <tr>
                <th scope="col">Duo</th>
                {players.map((p) => (
                  <th scope="col" key={p.steamId}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {players.map((a) => (
                <tr key={a.steamId}>
                  <th scope="row">{a.name}</th>
                  {players.map((b) => {
                    const list = pair(a.steamId, b.steamId);
                    return (
                      <td key={b.steamId}>
                        {a === b || !list.length ? (
                          "—"
                        ) : (
                          <a
                            style={{
                              backgroundColor:
                                "rgba(75, 220, 229," +
                                (0.07 + (0.42 * list.filter(won).length) / list.length) +
                                ")",
                            }}
                            href={"#compare/" + a.steamId + "/" + b.steamId}
                            aria-label={a.name + " and " + b.name + " " + rate(list)}
                          >
                            {rate(list)}
                          </a>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRow>
      </details>
      <Five games={games} />
      <h2>Who clicks with {player.name}?</h2>
      <p>Select a teammate · win rate and games.</p>
      <div className="hub-grid">
        {players
          .filter((p) => p !== player)
          .map((p) => {
            const list = pair(id, p.steamId);
            return (
              <button
                className="duo-pick"
                key={p.steamId}
                aria-pressed={partner === p}
                onClick={() => pick(p.steamId)}
              >
                <img {...portrait(p)} alt="" />
                {p.name}
                <strong>{rate(list)}</strong>
                {list.length > 0 && (
                  <meter aria-label={p.name + " win rate"} value={list.filter(won).length} max={list.length} />
                )}
              </button>
            );
          })}
      </div>
      <div className="hub-card">
        <h2>
          {player.name} × {partner.name}
        </h2>
        <div className="hub-line">
          <span>Together {rate(withP)}</span>
          <span>Apart {rate(without)}</span>
          <a href={"#compare/" + id + "/" + partner.steamId}>Full comparison →</a>
        </div>
        <p>
          {player.name} traded {partner.name} · {covers(stats, partner.steamId)} &nbsp; / &nbsp; {partner.name}{" "}
          traded {player.name} · {covers(back, id)}
        </p>
        <p>
          Friendly damage from {player.name} to {partner.name} ·{" "}
          {friendly.length
            ? friendly.reduce((a, b) => a + b, 0) + " HP across " + friendly.length + " tracked demos"
            : "awaiting detailed demos"}
        </p>
        <p>Opportunities count teammate deaths while you were alive, regardless of distance.</p>
      </div>
      <div className="hub-grid">
        {[duos, full].map((list, i) => (
          <article key={i} className="hub-card">
            <small>{i ? "Five stacks" : "Top duos"}</small>
            {!list.length && <p>No scored combinations</p>}
            {list.slice(0, 4).map((d) => (
              <div className="hub-line" key={d.key}>
                <span>{d.names}</span>
                <b>{rate(d.list)}</b>
              </div>
            ))}
          </article>
        ))}
      </div>
      <p>Sorted with two virtual wins and two losses to temper small samples. Displayed rates are unadjusted.</p>
      <h2>
        {player.name} · {stats.records.length} matches / {stats.demos.length} complete demos
      </h2>
      <div className="hub-grid">
        {metrics.slice(0, stats.demos.length ? 9 : 3).map(([title, value]) => (
          <div className="hub-card" key={title}>
            {title}
            <strong>{value ?? "—"}</strong>
          </div>
        ))}
      </div>
      {!!stats.swings.length && (
        <>
          <h2>Round swings · clutch wins</h2>
          <div className="hub-line">
            {stats.swings.slice(0, 8).map((r) => (
              <a key={r.id + r.round} href={"#review-" + r.id + "/rounds/" + r.round}>
                {mapLabel(r.map)} · R{r.round} ↗
              </a>
            ))}
          </div>
        </>
      )}
    </>
  );
}
