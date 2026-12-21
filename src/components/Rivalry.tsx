import { useState } from "react";
import { Export } from "./Career";
import { comparisonSample, comparableAxes, metrics } from "../data/comparison-sample";
import { players } from "../data/players";
import { formatMapName } from "../data/match-format";
import { row } from "../data/hub";
import { useResource } from "../data/use-resource";
import { loadTeamHistory } from "../data/team-history";
import competition from "virtual:nupix-replay-competition";
import "./Rivalry.css";

function number(value: number | undefined) {
  return value?.toFixed(2) ?? "—";
}
const scopes = [
  ["all", "All appearances"],
  ["together", "As teammates"],
  ["without", "Other player absent"],
];
const colors = ["#93f0ff", "#ffac69"];

export function Rivalry({ left, right }: { left: string; right: string }) {
  const { data, error, retry } = useResource(loadTeamHistory);
  const [limit, setLimit] = useState(0);
  const [map, setMap] = useState("");
  const [scope, setScope] = useState("all");
  const [side, setSide] = useState("both");
  if (error)
    return (
      <p>
        Match archive unavailable. <button onClick={retry}>Retry comparison</button>
      </p>
    );
  if (!data) return <p role="status">Loading career comparison…</p>;
  const names = [left, right].map((id) => players.find((p) => p.steamId === id)!.name);
  const maps = [
    ...new Set(data.matches.flatMap((g) => (g.map && (row(g, left) || row(g, right)) ? [g.map] : []))),
  ].sort();
  const pair = [left, right].map((id, i) =>
    comparisonSample(data.matches, id, i ? left : right, map, scope, limit || Infinity, competition),
  );
  const axes = comparableAxes(pair);
  const point = (i: number, r: number) => [
    140 + Math.sin((i * 2 * Math.PI) / axes.length) * r,
    140 - Math.cos((i * 2 * Math.PI) / axes.length) * r,
  ];
  const rates = pair.map((p) =>
    side === "ct" ? p.ct : side === "t" ? p.t : [p.ct[0] + p.t[0], p.ct[1] + p.t[1]],
  );
  const windowLabel =
    (map ? formatMapName(map) : "All maps") +
    " · " +
    (limit ? "Last " + limit : "All games") +
    " · " +
    scopes.find(([key]) => key === scope)![1];
  const values = metrics.map((_, i) => pair.map((p) => number(p.axis[i].value) + " (" + p.axis[i].count + ")"));
  return (
    <details className="career rivalry">
      <summary>
        Career comparison · {pair[0].count} / {pair[1].count} matches
      </summary>
      <div className="rivalry-filters">
        <label>
          Matches per player
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            {[0, 5, 10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n ? "Last " + n : "All matches"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Map
          <select value={map} onChange={(e) => setMap(e.target.value)}>
            <option value="">All maps</option>
            {maps.map((m) => (
              <option key={m} value={m}>
                {formatMapName(m)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Lineup
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            {scopes.map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        {data.live ? "Feed and archive" : "Saved history only"} · Most recent matches after filtering. Counts in
        parentheses show recorded matches for each average.
      </p>
      <div className="rivalry-grid">
        <table>
          <caption>Match averages and Leetify range</caption>
          <thead>
            <tr>
              <th scope="col">Stat</th>
              {names.map((name, i) => (
                <th key={name} scope="col" style={{ color: colors[i] }}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Matches</th>
              {pair.map((p, i) => (
                <td key={i}>{p.count}</td>
              ))}
            </tr>
            {metrics.map(([label], i) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {values[i].map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Rated games</th>
              {pair.map((p, i) => (
                <td key={i}>{p.rated}</td>
              ))}
            </tr>
            {(["low", "high", "spread"] as const).map((k) => (
              <tr key={k}>
                <th scope="row">{k === "low" ? "Low" : k === "high" ? "Peak" : "Spread"}</th>
                {pair.map((p, i) => (
                  <td key={i}>{number(p[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          {axes.length >= 3 ? (
            <svg
              viewBox="0 0 280 280"
              role="img"
              aria-label={
                "From top clockwise, " + axes.map((a) => a.label).join(", ") + ". Values in adjacent table."
              }
            >
              {[25, 50, 75, 100].map((r) => (
                <polygon
                  key={r}
                  points={axes.map((_, i) => point(i, r).join(",")).join(" ")}
                  stroke="#396077"
                  fill="none"
                />
              ))}
              {pair.map((_, j) => (
                <polygon
                  key={j}
                  points={axes.map((a, i) => point(i, 100 * a.values[j]).join(",")).join(" ")}
                  stroke={colors[j]}
                  strokeWidth="3"
                  strokeDasharray={j ? "6 3" : undefined}
                  fill={colors[j] + "22"}
                />
              ))}
              {axes.map((a, i) => {
                const [x, y] = point(i, 120);
                const offset = Math.abs(x - 140) > 95 ? (y > 150 ? 26 : axes.length === 4 ? -36 : -20) : 0;
                return (
                  <text
                    key={a.label}
                    x={Math.min(238, Math.max(42, x))}
                    y={y + 4 + offset}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="12"
                  >
                    {a.label}
                  </text>
                );
              })}
            </svg>
          ) : (
            <p>Too few comparable stats for a radar.</p>
          )}
          <p>
            {names[0]} solid · {names[1]} dashed. Each spoke scales to the higher average. The radar needs three
            stats with at least three samples each per player. Both-zero stats stay in the table.
          </p>
        </div>
      </div>
      <p>Spread is the standard deviation of at least five Leetify ratings. Lower means steadier performance.</p>
      <label>
        Replay rounds only
        <select value={side} onChange={(e) => setSide(e.target.value)}>
          <option value="both">Both sides</option>
          <option value="ct">CT</option>
          <option value="t">T</option>
        </select>
      </label>
      <div className="rivalry-rates">
        {rates.map(([wins, total], i) => (
          <span key={i}>
            {names[i]} ·{" "}
            {total
              ? Math.round((100 * wins) / total) + "% won (" + wins + "/" + total + " rounds)"
              : "No recorded rounds"}
          </span>
        ))}
      </div>
      {pair.every((p) => p.count > 0) && (
        <Export
          title={names.join(" vs ")}
          lines={[
            windowLabel,
            ...metrics.map(([label], i) => label + " · " + values[i].join(" / ")),
            "Rounds won · " +
              side.toUpperCase() +
              " · " +
              rates.map(([w, n]) => (n ? w + "/" + n : "—")).join(" vs "),
          ]}
        />
      )}
    </details>
  );
}
