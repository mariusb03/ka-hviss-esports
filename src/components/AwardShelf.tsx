import competition from "virtual:nupix-replay-competition";
import { lookupReplayRow } from "../data/extra-match-stats";
import { players } from "../data/players";
import type { ArchivedStatMatch } from "../data/match-stat-history";
import { highlightLibrary } from "../replay/videos";
export function AwardShelf({ matches }: { matches: ArchivedStatMatch[] }) {
  const rows = players.map((p) => {
    let clutches = 0,
      defenses = 0,
      spent = 0,
      kills = 0,
      mvps = 0;
    const ids = new Set<string>();
    for (const m of matches) {
      const r = m.stats.find((row) => row.steam64_id === p.steamId);
      if (!r) continue;
      const keys = [m.id, ...(m.previousIds ?? [])];
      keys.forEach((k) => ids.add(k));
      const stats = lookupReplayRow(r, keys.map((k) => competition[k]).find(Boolean));
      clutches += stats?.clutchWins ?? 0;
      defenses += stats?.defuseSurvivals ?? 0;
      spent += stats?.spent ?? 0;
      kills += stats?.spendKills ?? 0;
      if (
        r.leetify_rating != null &&
        m.stats.length >= 2 &&
        m.stats.every((v) => v.leetify_rating != null && v.leetify_rating <= r.leetify_rating!)
      )
        mvps++;
    }
    const clips = highlightLibrary.filter(
      (c) => ids.has(c.matchId) && c.player.toLowerCase() === p.name.toLowerCase(),
    );
    return {
      p,
      clutches,
      defenses,
      mvps,
      efficiency: spent > 0 ? Number(((kills * 10000) / spent).toFixed(2)) : 0,
      whiffs: clips.filter((c) => c.kind === "whiff").length,
      ninja: clips.filter((c) => c.kind === "ninja-defuse").length,
    };
  });
  const awards = [
    ["clutches", "Ice Cold", "Demo clutch wins"],
    ["defenses", "The Wall", "Defuses survived on CT"],
    ["efficiency", "The Economist", "Kills per $10k spent in demos"],
    ["ninja", "The Ninja", "Published ninja defuses"],
    ["whiffs", "Potato Aim", "Published whiffs"],
    ["mvps", "The GOAT", "Top Nupix Leetify ratings · fully rated matches"],
  ] as const;
  return (
    <details className="hall">
      <summary>Team awards · Selected period</summary>
      <div>
        {awards.map(([key, label, description]) => {
          const best = Math.max(...rows.map((r) => r[key]));
          return (
            <p key={key}>
              <small>
                {label} · {description}
              </small>
              {best > 0
                ? rows
                    .filter((r) => r[key] === best)
                    .map(({ p }) => (
                      <a key={p.steamId} href={"#player/" + p.steamId}>
                        {p.name} · {best}{" "}
                      </a>
                    ))
                : "No recorded winner"}
            </p>
          );
        })}
      </div>
    </details>
  );
}
