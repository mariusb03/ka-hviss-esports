import {
  isAverage,
  formatExtraStat,
  teamplayMetrics,
  utilityMetrics,
  type StatLeader,
} from "../data/extra-match-stats";
import { ids, mean } from "../data/hub";
import { rosterForm } from "../data/career";
import { highlightLibrary } from "../replay/videos";
import { isReverseClip, highlightClipKey, highlightTitle } from "../replay/video-format";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
export function Season({
  games,
  board,
  perMatch,
}: {
  games: Game[];
  board: Map<string, StatLeader[]>;
  perMatch: boolean;
}) {
  const roster = rosterForm(games);
  const longest = roster.toSorted((a, b) => b.streak - a.streak)[0];
  const steady = roster.filter((p) => p.spread != null).sort((a, b) => a.spread! - b.spread!)[0];
  const up = roster.filter((p) => p.delta != null && p.delta > 0).sort((a, b) => b.delta! - a.delta!)[0];
  const peak = roster.flatMap((p) => p.ratings.map((r) => ({ ...r, name: p.name }))).sort((a, b) => b.v - a.v)[0];
  const months = [...new Set(games.map((g) => g.finishedAt.slice(0, 7)))].sort().reverse();
  const picked = new Set(games.flatMap(ids));
  const misses = highlightLibrary.filter((c) => picked.has(c.matchId) && isReverseClip(c));
  return (
    <div className="career">
      <h3>Record book</h3>
      <div className="pills">
        {peak && (
          <a href={"#review-" + peak.g.id}>
            Best Leetify · {peak.name} {peak.v.toFixed(2)} ↗
          </a>
        )}
        {!!longest?.streak && (
          <span>
            Longest run · {longest.name} ×{longest.streak}
          </span>
        )}
        {steady && (
          <span>
            Steadiest · {steady.name} σ {steady.spread!.toFixed(2)}
          </span>
        )}
        {up && (
          <span>
            Most improved · {up.name} +{up.delta!.toFixed(2)}
          </span>
        )}
      </div>
      <details>
        <summary>Monthly champions</summary>
        <p>
          Highest average Leetify with at least three ratings per month. Steadiness uses standard deviation across
          five or more ratings. Improvement compares the latest five to the previous five.
        </p>
        {months.map((m) => {
          const list = roster
            .flatMap((p) => {
              const scores = p.ratings.filter((r) => r.g.finishedAt.startsWith(m));
              return scores.length >= 3 ? [{ p, n: scores.length, v: mean(scores.map((s) => s.v))! }] : [];
            })
            .sort((a, b) => b.v - a.v);
          return (
            <p key={m}>
              {m} ·{" "}
              {list.length
                ? list
                    .filter((x) => x.v === list[0].v)
                    .map((x) => x.p.name + " " + x.v.toFixed(2) + " (" + x.n + ")")
                    .join(" / ")
                : "No qualifier"}
            </p>
          );
        })}
      </details>
      <details className="shame">
        <summary>Hall of Shame · {misses.length} reverse clips</summary>
        <p>
          {perMatch ? "Per-match leaders" : "Total leaders"} for the selected period. Clip counts below only
          include published footage.
        </p>
        {[...teamplayMetrics, ...utilityMetrics]
          .filter((m) =>
            [
              "friendly-damage",
              "team-flashed",
              "self-flashes",
              "team-kills",
              "unused-utility",
              "fall-deaths",
            ].includes(m.id),
          )
          .map((m) => {
            const entries = board.get(m.id) ?? [];
            const top = entries[0];
            return top?.value > 0 ? (
              <p key={m.id}>
                {m.label} ·{" "}
                {entries
                  .filter((r) => r.rank === 1)
                  .map((r) => r.name)
                  .join(", ")}{" "}
                · {formatExtraStat(top.value, perMatch && !isAverage(m) ? "decimal" : m.unit)}
              </p>
            ) : null;
          })}
        {!misses.length && "No reverse clips in this period."}
        {[...new Set(misses.map((c) => c.kind))].map((kind) => (
          <details key={kind ?? "other"}>
            <summary>
              {kind ?? "Other"} · {misses.filter((c) => c.kind === kind).length}
            </summary>
            {misses
              .filter((c) => c.kind === kind)
              .map((c) => (
                <a key={c.src} href={"#highlights/" + c.matchId + "/" + highlightClipKey(c)}>
                  {c.player} · {highlightTitle(c)} · {c.finishedAt?.slice(0, 10)} R{c.round} ↗
                </a>
              ))}
          </details>
        ))}
      </details>
    </div>
  );
}
