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
        const names = buildHeadToHead(demo.rounds).filter(
          (q) => normalizeDemoName(q.name) === normalizeDemoName(p.name),
        );
        if (names.length !== 1) return [];
        return names[0].opponents.flatMap((o) => {
          const d = o.events.find((e) => !e.won) ?? o.events[0];
          return d
            ? [
                {
                  name: o.name,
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
    const grouped = [...new Set(rows.map((r) => normalizeDemoName(r.name)))].map((n) => {
      const matches = rows.filter((r) => normalizeDemoName(r.name) === n);
      const last = matches[0];
      return {
        ...last,
        meetings: matches.length,
        wins: matches.reduce((a, r) => a + r.wins, 0),
        losses: matches.reduce((a, r) => a + r.losses, 0),
        revenge: last.wins > last.losses && matches.slice(1).some((r) => r.losses > r.wins),
      };
    });
    show(grouped.filter((r) => r.meetings > 1).sort((a, b) => b.meetings - a.meetings));
    set(rows.filter((r) => r.losses).sort((a, b) => b.losses - a.losses)[0] ?? null);
    setBusy(false);
  }
  return (
    <div>
      {rivals.length > 0 && (
        <details open>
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
              ? "No matched duels · Retry"
              : "Find nemesis & rivals · last 10 replays"}
        </button>
      )}
    </div>
  );
}
