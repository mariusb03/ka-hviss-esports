import { story } from "../data/career";
import { useResource } from "../data/use-resource";
import { loadTeamHistory } from "../data/team-history";
import { ids, mean, row } from "../data/hub";
import type { ReviewRound } from "../data/match-review";
import type { ScoreboardPlayer } from "../data/match-scoreboard";
export default function Story({
  rounds,
  rows,
  id,
}: {
  rounds: ReviewRound[];
  rows: ScoreboardPlayer[];
  id: string;
}) {
  const result = story(rounds);
  const { data } = useResource(loadTeamHistory);
  const game = data?.matches.find((g) => ids(g).includes(id));
  const prior = game && data && !data.incomplete ? data.matches.filter((g) => g.finishedAt < game.finishedAt) : [];
  const awards = (
    [
      ["Entry", (p) => p.competition?.openingWins],
      ["Closer", (p) => p.competition?.clutchWins],
      ["Setup", (p) => p.flash_assist],
      ["Round MVPs", (p) => p.mvps],
    ] as [string, (p: ScoreboardPlayer) => number | null | undefined][]
  ).map(([title, get]) => {
    const best = Math.max(0, ...rows.map((p) => get(p) ?? 0));
    return best ? (
      <span key={title}>
        {title} ·{" "}
        {rows
          .filter((p) => get(p) === best)
          .map((p) => p.name)
          .join(" / ")}{" "}
        ×{best}
      </span>
    ) : null;
  });
  const metrics = (["dpr", "total_kills", "flash_assist", "mvps", "leetify_rating"] as const)
    .map((key, i) => {
      const values = rows.flatMap((p) => {
        const v = p[key],
          past = prior
            .flatMap((g) => {
              const n = row(g, p.steam64_id)?.[key];
              return n == null ? [] : [n];
            })
            .slice(0, 20);
        return v != null && past.length >= 3 ? [[v, mean(past)!]] : [];
      });
      const factor = key === "leetify_rating" ? 100 : 1;
      return {
        label: ["ADR", "Kills", "Flash assists", "MVPs", "Leetify"][i],
        now: (mean(values.map((v) => v[0])) ?? 0) * factor,
        then: (mean(values.map((v) => v[1])) ?? 0) * factor,
        n: values.length,
      };
    })
    .filter((m) => m.n);
  return (
    <>
      {result && (
        <div className="story-line">
          <b>{result.title}</b> Won {result.finish} of the final {result.count} rounds.{" "}
          {result.longest >= 2 && (
            <a href={"#review-" + id + "/rounds/" + (result.end - result.longest + 1)}>
              Watch the {result.longest}-round run ↗
            </a>
          )}
        </div>
      )}
      <div className="pills">{awards}</div>
      <div className="phone-board">
        {rows.map((p) => (
          <details key={p.steam64_id}>
            <summary>
              {p.name} · {p.total_kills}/{p.total_deaths}/{p.total_assists} ·{" "}
              {p.dpr == null ? "—" : Math.round(p.dpr)} ADR
            </summary>
            Premier {p.cs_rating_after ?? "—"} · Leetify{" "}
            {p.leetify_rating == null ? "—" : (p.leetify_rating * 100).toFixed(2)} ·{" "}
            <a href={"#review-" + id + "/stats?player=" + p.steam64_id}>All stats ↗</a>
          </details>
        ))}
      </div>
      {metrics.length > 0 && (
        <details className="baseline">
          <summary>Team vs. usual form</summary>
          <p>
            Cyan is current and orange is historical, clockwise from ADR. Comparing each player’s previous 3–20
            recorded results. Differences are relative to the historical average.
          </p>
          {metrics.length === 5 && (
            <svg
              width="190"
              viewBox="0 0 220 220"
              role="img"
              aria-label="Team averages clockwise from ADR. Orange is historical. Cyan is current."
            >
              {["then", "now"].map((k, j) => (
                <polygon
                  key={k}
                  fill={j ? "#91edff33" : "#ffb37233"}
                  stroke={j ? "#91edff" : "#ffb372"}
                  strokeWidth="3"
                  points={metrics
                    .map((m, i) => {
                      const offset = i === 4 ? Math.max(10, Math.abs(m.now), Math.abs(m.then)) : 0;
                      const r =
                        ((offset + (j ? m.now : m.then)) / Math.max(1, offset + Math.max(m.now, m.then))) * 100;
                      return [
                        110 + Math.sin((i * 2 * Math.PI) / 5) * r,
                        110 - Math.cos((i * 2 * Math.PI) / 5) * r,
                      ].join(",");
                    })
                    .join(" ")}
                />
              ))}
            </svg>
          )}
          {metrics.map((m) => (
            <div key={m.label}>
              {m.label} · {m.now.toFixed(1)} vs {m.then.toFixed(1)} ({m.n} players)
              <meter
                min={-Math.max(Math.abs(m.then), Math.abs(m.now), 1)}
                max={Math.max(Math.abs(m.now), Math.abs(m.then), 1)}
                value={m.now - m.then}
              />{" "}
              <b style={{ color: m.now >= m.then ? "var(--accent)" : "#ffad70" }}>
                {m.now >= m.then ? "+" : ""}
                {(m.now - m.then).toFixed(1)}
              </b>
            </div>
          ))}
        </details>
      )}
    </>
  );
}
