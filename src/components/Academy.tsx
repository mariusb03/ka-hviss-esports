import { useMemo, useState } from "react";
import competition, { matchRounds } from "virtual:nupix-replay-competition";
import damage from "virtual:nupix-replay-stats";
import { lookupReplayRow } from "../data/extra-match-stats";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { players } from "../data/players";
import { ids, mean, performance as stats, row, rate, won } from "../data/hub";
import { attributes, insight, sessionTrend } from "../data/season";
import { mapLabel } from "../data/match-format";
import { portrait } from "../data/stage";
import type { Motion, RoundEconomy } from "../replay/review";
const fixed = (n?: number) => (n == null ? "—" : n.toFixed(1));
export function Academy({ games, id }: { games: Game[]; id: string }) {
  const p = players.find((p) => p.steamId === id)!;
  const { items, overall, totals, edition, dates } = attributes(games, id, competition);
  const { hours, starts, late } = sessionTrend(games, id);
  const latest = stats(games.slice(0, 10), id, competition);
  const before = stats(games.slice(10, 20), id, competition);
  const [month] = useState(() => new Date().toISOString().slice(0, 7));
  const specials = games.flatMap((g) => {
    const r = row(g, id),
      k = ids(g).find((key) => damage[key]);
    const d = k && r ? lookupReplayRow(r, damage[k]) : undefined;
    const total = g.stats.filter((x) => x.initial_team_number === r?.initial_team_number);
    const demo = ids(g)
      .map((key) => competition[key])
      .find(Boolean);
    const personal = r && demo ? lookupReplayRow(r, demo) : undefined;
    const first = ids(g)
      .map((key) => matchRounds[key])
      .find(Boolean)
      ?.results.slice(0, 15);
    const title = personal?.oneVsFive
      ? "Last potato · 1v5"
      : won(g) &&
          first?.filter((r) => r.winner === "opponent").length === 12 &&
          first.filter((r) => r.winner === "main").length === 3
        ? "Down 3–12"
        : d && d.teamKills >= 3
          ? "Public menace"
          : r?.total_kills &&
              total.length === 5 &&
              total.every((x) => x.total_kills != null) &&
              r.total_kills > total.reduce((a, x) => a + x.total_kills!, 0) / 2
            ? "One man army"
            : r?.dpr != null && r.dpr >= 110 && (r.rounds_survived_percentage ?? Infinity) < 0.2
              ? "Glass cannon"
              : null;
    return title ? [{ title, g }] : [];
  });
  const reaction = latest.records.flatMap((r) => r.p.reaction_time ?? []);
  const flash = latest.records.filter((r) => r.p.flashbang_thrown != null && r.p.flashbang_hit_foe != null);
  const attempts = flash.reduce((v, r) => v + r.p.flashbang_thrown!, 0);
  const opportunities = latest.records.filter(
    (r) => r.p.trade_kill_opportunities != null && r.p.trade_kills_succeed != null,
  );
  const chances = opportunities.reduce((v, r) => v + r.p.trade_kill_opportunities!, 0);
  const [pins, pin] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("nupix:pins:" + id) ?? "[]");
      if (Array.isArray(v)) return v.slice(0, 3);
    } catch {
      /*session*/
    }
    return [];
  });
  const badges = [
    ...totals
      .filter(([, n, steps]) => n >= steps[0])
      .map(
        ([title, count, steps]) =>
          title + " · " + ["", "Bronze", "Silver", "Gold", "Diamond"][steps.filter((t) => count >= t).length],
      ),
    ...new Set(specials.map((x) => x.title)),
  ];
  const activePins = badges.filter((b) => pins.includes(b.split(" · ")[0]));
  const ranked = items.filter(([, v]) => v != null).sort((a, b) => b[1]! - a[1]!);
  const ratio = latest.opening + latest.losses;
  return (
    <div className="lab">
      <div className="pass" data-edition={edition}>
        <div className="pass-head">
          <img {...portrait(p)} alt="" />
          <div>
            <small>{edition} · Overall</small>
            <h3>
              {overall ?? "—"} · {p.name}
            </h3>
          </div>
        </div>
        <div className="attributes">
          {items.map(([label, v]) => (
            <span key={label}>
              {label} <b>{v ?? "—"}</b>
            </span>
          ))}
        </div>
      </div>
      {ranked.length > 1 && (
        <div className="focus-pair">
          <span>
            Strength <b>{ranked[0][0]}</b>
          </span>
          <span>
            Focus <b>{ranked.at(-1)![0]}</b>
          </span>
        </div>
      )}
      <div id="showcase">
        <div className="pills">
          {activePins.map((b) => (
            <strong key={b}>✦ {b}</strong>
          ))}
        </div>
        <details>
          <summary>Achievement showcase · {activePins.length}/3</summary>
          <p>Pin earned badges to this profile on this device.</p>
          {badges.length
            ? badges.map((b) => {
                const key = b.split(" · ")[0],
                  on = pins.includes(key);
                return (
                  <button
                    key={b}
                    aria-pressed={on}
                    disabled={!on && pins.length === 3}
                    onClick={() => {
                      const next = on ? pins.filter((x) => x !== key) : [...pins, key];
                      pin(next);
                      try {
                        localStorage.setItem("nupix:pins:" + id, JSON.stringify(next));
                      } catch {
                        /*session*/
                      }
                    }}
                  >
                    {on ? "★ " : "☆ "}
                    {b}
                  </button>
                );
              })
            : "No badges earned yet."}
        </details>
      </div>
      <details>
        <summary>How the card works</summary>Fan ratings capped at 1–99. Overall averages at least three
        attributes. Last 20 appearances, minimum five observations. Spray accuracy % × 1.6, utility 45 + 14 per
        flash assist/game, impact 65 + 6 per Leetify point, teamwork 40 + 10 per trade/game. Career consistency is
        100 minus 1.5 × ADR deviation. Clutch is 40 + 90 × win fraction from five or more attempts. Two aces in one
        match earn Legendary. A latest ADR peak earns Record breaker. Mean Leetify +3 earns In form.
      </details>
      <details>
        <summary>Medal progression · through {month}</summary>
        {totals.map(([title, count, steps], i) => {
          const level = steps.filter((n) => count >= n).length;
          return (
            <div className="tier" key={title} data-level={level}>
              <b>{title}</b> · {["Unranked", "Bronze", "Silver", "Gold", "Diamond"][level]} · {count}
              {level < 4 ? " / " + steps[level] : ""}
              {level > 0 && <small>Reached {dates[i]?.[level - 1]?.slice(0, 10)}</small>}
              <progress aria-label={title} value={count} max={steps[level] ?? steps[3]} />
            </div>
          );
        })}
        <p>Only recorded stats count. Clutches require a demo.</p>
        {specials
          .filter((x, i) => specials.findIndex((y) => x.title === y.title) === i)
          .map((x) => (
            <a key={x.title} href={"#review-" + x.g.id}>
              ✦ {x.title} · {x.g.finishedAt.slice(0, 10)}
            </a>
          ))}
      </details>
      <details id="coach">
        <summary>Coach · your last ten appearances</summary>
        <p>
          ADR {fixed(latest.avg)} over {latest.adr.length} recorded games vs {fixed(before.avg)} across the
          previous {before.adr.length}.
        </p>
        {reaction.length >= 3 && (
          <p>
            Time to damage · {Math.round(1000 * mean(reaction)!)} ms across {reaction.length} matches
          </p>
        )}
        {attempts > 0 && (
          <p>
            {fixed(flash.reduce((v, r) => v + r.p.flashbang_hit_foe!, 0) / attempts)} enemies flashed per throw ·{" "}
            {attempts} flashes
          </p>
        )}
        {chances > 0 && (
          <p>
            {opportunities.reduce((v, r) => v + r.p.trade_kills_succeed!, 0)} successful trades from {chances}{" "}
            chances
          </p>
        )}
        {latest.close.length > 0 && (
          <p>Close matches · {rate(latest.close)} games decided by two rounds or fewer, including draws.</p>
        )}
        {ratio >= 5 && (
          <p>
            {latest.opening} of {ratio} opening duels won.{" "}
            {latest.opening < latest.losses
              ? "Review the first duel in your next replay with a teammate."
              : "Opening duels are a strength in this sample."}
          </p>
        )}
        {latest.spent > 0 && (
          <p>
            {fixed((1000 * latest.kills) / latest.spent)} kills per $1,000 spent · {latest.demos.length} demos.
          </p>
        )}
        {latest.records
          .filter((r) => r.demo && r.demo.openingLosses > r.demo.openingWins)
          .slice(0, 3)
          .map((r) => (
            <a key={r.g.id} href={"#review-" + r.key + "/rounds"}>
              {mapLabel(r.g.map ?? "Unknown")} · {r.demo!.openingLosses} opening losses ↗
            </a>
          ))}
        {latest.swings.slice(0, 3).map((x) => (
          <a key={x.id + x.round} href={"#review-" + x.id + "/rounds/" + x.round}>
            Study {mapLabel(x.map ?? "Unknown")} round {x.round} ↗
          </a>
        ))}
        <h4>Session patterns</h4>
        {starts.length >= 3 && late.length >= 3 ? (
          <p>
            First game {fixed(mean(starts))} ADR ({starts.length}) · third or later {fixed(mean(late))} (
            {late.length}). Sessions use rated games within 90 minutes of each other. Fatigue can’t be inferred.
          </p>
        ) : (
          <p>Need three session starts and three late-session games with ADR.</p>
        )}
        {hours.map((v, i) => (
          <p key={i}>
            {i * 6}–{i * 6 + 6} UTC · {v.length >= 3 ? fixed(mean(v)) + " ADR" : "Small sample"} ({v.length})
          </p>
        ))}
      </details>
      <a href={"#hub?tab=studio&film=" + id}>Generate my fragmovie ↗</a>
    </div>
  );
}
export function RoundLab({
  motion,
  economy,
  jump,
}: {
  motion: Motion;
  economy?: RoundEconomy;
  jump: (n: number) => void;
}) {
  const rows = useMemo(
    () => motion.players.map((p, i) => ({ ...insight(motion, i, economy), p })),
    [motion, economy],
  );
  return (
    <details className="lab">
      <summary>Round lab · spacing & pressure</summary>
      <p>
        {motion.bomb ? "Plant " + (motion.bomb.site ?? "") + " · " + fixed(motion.bomb.ms / 1000) + " s. " : ""}
        Distance to nearest living teammate 0.25 seconds before death, in game units. Straight-line distance
        ignores walls. Select a death to review it.
      </p>
      {rows.map(({ distance, clutch, after, spent, kills, time, p }, i) => (
        <button key={i} disabled={time == null} onClick={() => jump(Math.max(0, time! - 3000))}>
          {p.name} · {time == null ? "Survived" : distance == null ? "No nearby sample" : distance + " units"} ·{" "}
          {clutch} last alive kills · {after} after plant · {kills} K / {spent == null ? "—" : "$" + spent}
        </button>
      ))}
    </details>
  );
}
export function Five({ games }: { games: Game[] }) {
  const [team, set] = useState<string[]>([]);
  const recent = games
    .map((g) => players.filter((p) => row(g, p.steamId)).map((p) => p.steamId))
    .find((a) => a.length === 5);
  const [swap, replace] = useState("");
  const shared = games.filter(
    (g) =>
      team.length >= 2 &&
      team.every(
        (id) =>
          row(g, id)?.initial_team_number &&
          row(g, id)?.initial_team_number === row(g, team[0])?.initial_team_number,
      ),
  );
  const maps = [...new Set(shared.map((g) => g.map))]
    .map((map) => ({ map, list: shared.filter((g) => g.map === map && g.teamScore) }))
    .sort(
      (a, b) =>
        (b.list.filter(won).length + 1) / (b.list.length + 2) -
        (a.list.filter(won).length + 1) / (a.list.length + 2),
    );
  const roles = team.map((id) => {
    const s = stats(games.filter((g) => row(g, id)).slice(0, 20), id, competition);
    const base = mean(s.records.flatMap((r) => r.p.leetify_rating ?? []));
    const withTeam = shared.flatMap((g) => row(g, id)?.leetify_rating ?? []);
    return {
      id,
      name: players.find((p) => p.steamId === id)!.name,
      entry: s.demos.length >= 3 ? (s.opening + s.losses) / s.demos.length : 0,
      flash: mean(s.records.flatMap((r) => r.p.flash_assist ?? [])) ?? 0,
      delta: base != null && withTeam.length >= 3 ? 100 * (mean(withTeam)! - base) : undefined,
    };
  });
  const entry = roles.toSorted((a, b) => b.entry - a.entry)[0];
  const support = roles.filter((p) => p !== entry || !entry.entry).sort((a, b) => b.flash - a.flash)[0];
  return (
    <details className="lab">
      <summary>Build your five · {team.length}/5</summary>
      {recent && (
        <button
          onClick={() => {
            set(recent);
            replace("");
          }}
        >
          Last five
        </button>
      )}
      {team.length >= 2 && team.length < 5 && <p>{rate(shared)} scored games with these players</p>}
      {team.length === 5 && (
        <label>
          Preview a swap{" "}
          <select value={swap} onChange={(e) => replace(e.target.value)}>
            <option value="">Select outgoing player</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {team.includes(swap) &&
        players
          .filter((p) => !team.includes(p.steamId))
          .map((p) => {
            const next = team.map((k) => (k === swap ? p.steamId : k));
            return (
              <button
                key={p.steamId}
                onClick={() => {
                  set(next);
                  replace("");
                }}
              >
                {p.name} ·{" "}
                {rate(
                  games.filter((g) =>
                    next.every(
                      (id) =>
                        row(g, id)?.initial_team_number === row(g, p.steamId)?.initial_team_number && row(g, id),
                    ),
                  ),
                )}{" "}
                games
              </button>
            );
          })}
      <div className="pills">
        {players.map((p) => (
          <button
            key={p.steamId}
            aria-pressed={team.includes(p.steamId)}
            disabled={team.length === 5 && !team.includes(p.steamId)}
            onClick={() =>
              set(team.includes(p.steamId) ? team.filter((x) => x !== p.steamId) : [...team, p.steamId])
            }
          >
            {p.name}
          </button>
        ))}
      </div>
      {team.length === 5 && (
        <>
          <p>{shared.length ? rate(shared) + " scored games together" : "No exact lineup games yet."}</p>
          <p>
            Suggested entry · {entry.entry ? entry.name : "More demos needed"} · Support ·{" "}
            {support.flash ? support.name : "More data needed"}
          </p>
          <small>
            Based on opening participation and flash assists across up to 20 appearances. Leetify differences need
            three shared games.
          </small>
          {roles.map((p) => (
            <p key={p.id}>
              {p.name} · {fixed(p.delta)} vs usual
            </p>
          ))}
          {maps.map((m) => (
            <p key={m.map}>
              {mapLabel(m.map ?? "Unknown")} · {rate(m.list)}
            </p>
          ))}
          <a href={"#map-prep?five=" + team.join(",")}>Check veto ↗</a>
        </>
      )}
    </details>
  );
}
