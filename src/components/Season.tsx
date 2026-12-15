import { useEffect, useState } from "react";
import { formatExtraStat, teamplayMetrics, utilityMetrics, type StatLeader } from "../data/extra-match-stats";
import { players } from "../data/players";
import { ids, row, mean, weekStart } from "../data/hub";
import { form } from "../data/career";
import { highlightLibrary } from "../replay/videos";
import { isReverseClip, highlightClipKey, highlightTitle } from "../replay/video-format";
import { useResource } from "../data/use-resource";
import { loadTeamHistory } from "../data/team-history";
import { portrait } from "../data/stage";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
function race(games: Game[]) {
  return players.map((p) => ({ ...p, ...form(games, p.steamId) })).filter((v) => v.played.length);
}
export function Season({
  games,
  board,
  perMatch,
}: {
  games: Game[];
  board: Map<string, StatLeader[]>;
  perMatch: boolean;
}) {
  const roster = race(games);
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
                · {formatExtraStat(top.value, perMatch ? "decimal" : m.unit)}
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
function read(key: string) {
  try {
    return localStorage.getItem("nupix:" + key) ?? "";
  } catch {
    return "";
  }
}
export function Digest() {
  const { data } = useResource(loadTeamHistory);
  const [today] = useState(() => new Date());
  const [before] = useState(() => read("visit"));
  const [seen] = useState(() => new Set(read("seen-clips").split("|")));
  const [last] = useState(() => read("latestAward"));
  const [clear, mark] = useState(false);
  useEffect(() => {
    if (data?.live)
      try {
        localStorage.setItem("nupix:visit", today.toISOString());
        localStorage.setItem("nupix:seen-clips", highlightLibrary.map((c) => c.src).join("|"));
      } catch {
        /* disabled */
      }
  }, [data, today]);
  if (!data) return null;
  const matches = data.matches;
  const fresh = matches.filter((g) => before && g.finishedAt > before);
  const clips = highlightLibrary.filter((c) => before && !seen.has(c.src));
  const anniversary = matches.find(
    (m) =>
      m.finishedAt.slice(5, 10) === today.toISOString().slice(5, 10) &&
      m.finishedAt.slice(0, 4) !== today.toISOString().slice(0, 4),
  );
  const roster = race(matches);
  const star = race(matches.filter((g) => g.finishedAt >= weekStart(today)))
    .filter((r) => r.avg != null)
    .sort((a, b) => b.avg! - a.avg!)[0];
  const pace = roster
    .map((p) => {
      const kills = p.played.reduce((n, g) => n + (row(g, p.steamId)?.total_kills ?? 0), 0);
      return { p, kills, left: 100 - (kills % 100) };
    })
    .sort((a, b) => a.left - b.left)[0];
  const records = roster.filter(
    (p) =>
      p.ratings.length >= 2 &&
      p.ratings[0].g.finishedAt > before &&
      p.ratings.slice(1).every((v) => v.v < p.ratings[0].v),
  );
  return (
    <details className="career digest">
      <summary>
        Team updates ·{" "}
        {clear
          ? "Read"
          : before
            ? fresh.length + " games · " + clips.length + " clips since last visit"
            : "Latest activity"}
      </summary>
      {star && (
        <a className="week-star" href={"#player/" + star.steamId}>
          <img {...portrait(star)} alt="" />
          This week · {star.name} · {star.avg!.toFixed(2)} mean Leetify ({star.ratings.length})
        </a>
      )}
      {pace && (
        <p>
          {pace.p.name} needs {pace.left} more recorded kills for {(pace.kills + pace.left).toLocaleString()}.
        </p>
      )}
      {last && <p>Latest badge on this browser · {last}</p>}
      {anniversary && (
        <a href={"#review-" + anniversary.id}>On this day · {anniversary.finishedAt.slice(0, 10)} ↗</a>
      )}
      {!clear && (
        <>
          {records.map((p) => (
            <a key={p.steamId} href={"#review-" + p.ratings[0].g.id}>
              {p.name} · personal Leetify record ↗
            </a>
          ))}
          {fresh.slice(0, 5).map((g) => (
            <a key={g.id} href={"#review-" + g.id}>
              {g.map} · {g.teamScore?.join("–")} ↗
            </a>
          ))}
          {clips.slice(0, 4).map((c) => (
            <a key={c.src} href={"#highlights/" + c.matchId + "/" + highlightClipKey(c)}>
              {c.player} · {highlightTitle(c)} ↗
            </a>
          ))}
          <button onClick={() => mark(true)}>Dismiss updates</button>
        </>
      )}
      <small>Based on match dates and published clips · {data.live ? "Latest feed" : "Saved history"}</small>
    </details>
  );
}
