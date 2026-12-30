import { Partnership } from "../features/chemistry/Partnership";
import { pairings } from "../features/chemistry/pairings";
import ScrollRow from "./ScrollRow";
import { useMatchFeed } from "../data/feeds";
import damage from "virtual:nupix-replay-stats";
import { lookupReplayRow } from "../data/extra-match-stats";
import { ids, won } from "../data/hub";
import { useMemo, useState } from "react";
import { players, type Player } from "../data/players";
import { groups, performance, row, rate, pct, mean } from "../data/hub";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import competition from "virtual:nupix-replay-competition";
import { formatMapName as mapLabel } from "../data/match-format";
export default function Chemistry({ games, player: initial }: { games: Game[]; player: Player }) {
  const [map, set] = useState("");
  const [player, focus] = useState(initial);
  const [selected, pick] = useState<Player>();
  const filtered = useMemo(() => games.filter((g) => !map || g.map === map), [games, map]);
  const board = useMemo(() => pairings(filtered, competition), [filtered]);
  const { scored, pairs: duos } = board;
  const full = groups(scored, 5);
  const id = player.steamId;
  const pair = (a: string, b: string) => duos.find((d) => d.key === [a, b].sort().join("/"))?.list ?? [];
  const stats = performance(filtered, id, competition);
  const candidates = duos.filter((d) => d.a === id || d.b === id);
  const suggested = candidates.find((d) => d.list.length >= 5) ?? candidates[0];
  const partner =
    selected ??
    players.find((p) => p.steamId === (suggested?.a === id ? suggested.b : suggested?.a)) ??
    players.find((p) => p.steamId !== id)!;
  const withP = pair(id, partner.steamId);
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
      <Partnership
        board={board}
        player={player}
        partner={partner}
        select={(a, b) => {
          focus(a);
          pick(b);
        }}
        maps={[...new Set(games.flatMap((g) => (g.map ? [g.map] : [])))].sort()}
        map={map}
        setMap={(m) => {
          set(m);
          pick(partner);
        }}
      />
      <a href={`#hub?tab=builder&five=${id},${partner.steamId}`}>
        Build around {player.name} + {partner.name} ↗
      </a>
      {friendly.length > 0 && (
        <p>
          Friendly damage from {player.name} to {partner.name} · {friendly.reduce((a, b) => a + b, 0)} HP across{" "}
          {friendly.length} tracked demos
        </p>
      )}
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
      <details className="hub-card">
        <summary>More combinations and individual stats</summary>
        <div className="hub-grid">
          {[board.ranked, full].map((list, i) => (
            <article key={i} className="hub-card">
              <small>{i ? "Five stacks" : "Top duos · 5+ games"}</small>
              {!list.length && <p>{i ? "No scored combinations" : "No duo has five games yet."}</p>}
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
      </details>
    </>
  );
}
