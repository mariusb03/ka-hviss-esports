import { meetingsForName } from "../features/players/report/rivalry";
import { useState } from "react";
import { ids, row } from "../data/hub";
import type { ArchivedStatMatch } from "../data/match-stat-history";
import { publishedReview } from "../replay/published";
import { normalizeDemoName } from "../replay/review";
import { buildHeadToHead } from "../replay/head-to-head";
export default function Nemesis({ games, id }: { games: ArchivedStatMatch[]; id: string }) {
  const [rivals, show] = useState<
    { name: string; meetings: number; wins: number; losses: number; path: string; revenge: boolean }[]
  >([]);
  const [armory, equip] = useState<{ name: string; count: number; path: string }[]>([]);
  const [sample, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, set] = useState<{ name: string; losses: number; path: string } | null>();
  async function scan() {
    setBusy(true);
    const choices = games
      .flatMap((g) => {
        const key = ids(g).find((k) => publishedReview(k));
        const p = row(g, id);
        return key && p ? [{ key, p }] : [];
      })
      .slice(0, 10);
    const data = await Promise.allSettled(
      choices.map(async ({ key, p }) => {
        const demo = await publishedReview(key)!();
        const records = buildHeadToHead(demo.rounds);
        const exact = records.find((q) => q.id === id);
        const names = exact
          ? [exact]
          : records.filter((q) => normalizeDemoName(q.name) === normalizeDemoName(p.name));
        if (names.length !== 1 || (names[0].id !== id && /^\d{17}$/.test(names[0].id))) return [];
        return names[0].opponents.flatMap((o) => {
          const d = o.events.find((e) => !e.won) ?? o.events[0];
          return d
            ? [
                {
                  key,
                  name: o.name,
                  weapons: o.events
                    .filter((e) => e.won && e.weapon)
                    .map((e) => ({
                      name: e.weapon.replace(/^weapon_/, "").toUpperCase(),
                      path: "#review-" + key + "/rounds/" + e.round + "?at=" + Math.max(0, e.ms - 2500),
                    })),
                  losses: o.losses,
                  wins: o.wins,
                  path: "#review-" + key + "/rounds/" + d.round + "?at=" + Math.max(0, d.ms - 2500),
                },
              ]
            : [];
        });
      }),
    );
    const rows = data.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    report(
      data.filter((r) => r.status === "fulfilled" && r.value.length).length +
        " of " +
        choices.length +
        " replays matched",
    );
    const counts = new Map<string, { name: string; count: number; path: string }>();
    for (const r of rows)
      for (const item of r.weapons) {
        const old = counts.get(item.name);
        if (old) old.count++;
        else counts.set(item.name, { ...item, count: 1 });
      }
    equip([...counts.values()].sort((a, b) => b.count - a.count).slice(0, 3));
    const grouped = [...new Set(rows.map((r) => normalizeDemoName(r.name)))].map((n) => {
      const matches = rows.filter((r) => normalizeDemoName(r.name) === n);
      const last = matches[0];
      return {
        ...last,
        ...meetingsForName(matches),
        wins: matches.reduce((a, r) => a + r.wins, 0),
        losses: matches.reduce((a, r) => a + r.losses, 0),
      };
    });
    show(grouped.filter((r) => r.meetings > 1).sort((a, b) => b.meetings - a.meetings));
    set(rows.filter((r) => r.losses).sort((a, b) => b.losses - a.losses)[0] ?? null);
    setBusy(false);
  }
  return (
    <div className="dna-scan">
      {sample && <span role="status">{sample}</span>}
      {armory.length > 0 && (
        <div>
          <small>Signature weapons · kills</small>
          {armory.map((w) => (
            <a key={w.name} href={w.path}>
              {w.name} × {w.count} ↗
            </a>
          ))}
        </div>
      )}
      {rivals.length > 0 && (
        <details>
          <summary>Rivalries · matching names only</summary>
          <p>Different accounts can share a name. Scores are duel wins and losses.</p>
          {rivals.map((r) => (
            <p key={r.name}>
              <a href={r.path}>
                {r.name} · {r.wins}–{r.losses} across {r.meetings} games {r.revenge ? "· Comeback" : ""} ↗
              </a>
            </p>
          ))}
        </details>
      )}
      {result ? (
        <a href={result.path}>
          Single-match nemesis · {result.name} · {result.losses} deaths in one match ↗
        </a>
      ) : (
        <button disabled={busy} onClick={scan}>
          {busy
            ? "Checking duels…"
            : result === null
              ? armory.length
                ? "No deaths in matched replays · Retry"
                : "No matched duels · Retry"
              : "Reveal weapons & nemesis · last 10 replays"}
        </button>
      )}
    </div>
  );
}
