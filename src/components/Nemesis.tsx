import { useState } from "react";
import { ids, row } from "../data/hub";
import type { ArchivedStatMatch } from "../data/match-stat-history";
import { publishedReview } from "../replay/published";
import { normalizeDemoName } from "../replay/review";
import { buildHeadToHead } from "../replay/head-to-head";
export default function Nemesis({ games, id }: { games: ArchivedStatMatch[]; id: string }) {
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
          const d = o.events.find((e) => !e.won);
          return d
            ? [
                {
                  name: o.name,
                  losses: o.losses,
                  path: "#review-" + key + "/rounds/" + d.round + "?at=" + Math.max(0, d.ms - 2500),
                },
              ]
            : [];
        });
      }),
    );
    set(
      data.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).sort((a, b) => b.losses - a.losses)[0] ??
        null,
    );
    setBusy(false);
  }
  return result ? (
    <a href={result.path}>
      Single-match nemesis · {result.name} · {result.losses} deaths in one match ↗
    </a>
  ) : (
    <button disabled={busy} onClick={scan}>
      {busy ? "Checking duels…" : result === null ? "No matched duels · Retry" : "Find nemesis · last 10 replays"}
    </button>
  );
}
