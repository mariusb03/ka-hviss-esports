import { Podium } from "./Competition";
import { formatExtraStat, isAverage, type ExtraMetric, type StatLeader } from "../data/extra-match-stats";
import { players } from "../data/players";
const portraits = new Map(players.map((player) => [player.steamId, player.image]));
function Rankings({ rows, metric, maximum }: { rows: StatLeader[]; metric: ExtraMetric; maximum: number }) {
  return (
    <ol className="leaderboard-positions" aria-label={`${metric.label} ranking`}>
      {rows.map((row, i) => (
        <li key={row.id} className={row.rank === 1 && row.value > 0 ? "leaderboard-position--first" : undefined}>
          <span className="leaderboard-place">
            <span className="sr-only">Rank </span>
            {row.rank}
          </span>
          <img src={portraits.get(row.id)} alt="" width="32" height="32" loading="lazy" />
          <div className="leaderboard-player">
            <a href={`#player/${row.id}`}>{row.name}</a>
            <small>
              {row.matches} {row.matches === 1 ? "match" : "matches"}
              {i > 0 &&
                (rows[i - 1].rank === row.rank
                  ? " · tied"
                  : " · gap " + formatExtraStat(Math.abs(row.value - rows[i - 1].value), metric.unit))}
            </small>
          </div>
          <strong>{formatExtraStat(row.value, metric.unit)}</strong>
          {maximum > 0 && (
            <span
              className="leaderboard-meter"
              aria-hidden="true"
              style={{ width: (row.value / maximum) * 100 + "%" }}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

export default function StatCard({
  myId,
  compact,
  featured,
  fresh,
  perMatch,
  metric,
  rows,
  previous,
}: {
  compact?: boolean;
  featured: boolean;
  fresh: boolean;
  perMatch: boolean;
  myId: string | null;
  metric: ExtraMetric;
  rows: StatLeader[];
  previous: StatLeader[];
}) {
  const mine = rows.find((row) => row.id === myId);
  const target = rows.findLast((r) => mine && r.rank < mine.rank);
  const maximum =
    metric.order !== "asc" && rows.every((row) => row.value >= 0)
      ? Math.max(0, ...rows.map((row) => row.value))
      : 0;
  const measure =
    metric.order === "asc"
      ? "Fastest average"
      : isAverage(metric)
        ? "Match average"
        : perMatch
          ? "Per match"
          : "Total";
  const runner = rows[1];
  const gap = runner ? Math.abs(rows[0].value - runner.value) : 0;
  const displayGap =
    metric.unit === "percent" ? (gap * 100).toFixed(1) + " pp" : formatExtraStat(gap, metric.unit);
  const roundedZero = gap > 0 && !/[1-9]/.test(displayGap);
  const before = previous.find((r) => r.id === myId);
  const duel = featured
    ? rows
        .slice(1)
        .map((r, i) => ({ a: rows[i], b: r, gap: Math.abs(rows[i].value - r.value) }))
        .sort((a, b) => a.gap - b.gap)[0]
    : undefined;
  return (
    <article
      className={`leaderboard-card leaderboard-card--${metric.source}`}
      aria-labelledby={`leaderboard-${metric.id}`}
    >
      <header>
        <h3 id={`leaderboard-${metric.id}`}>{metric.label}</h3>
        <p>
          {measure} · {metric.source === "demo" ? "CS2 demos" : "Leetify"}
        </p>
      </header>
      {rows.length ? (
        <>
          {!compact ? (
            <Podium fresh={fresh} rows={rows} previous={previous} metric={metric} />
          ) : (
            <Rankings maximum={maximum} rows={rows.slice(0, 3)} metric={metric} />
          )}
          {runner && !compact && (
            <a className="podium-chase" href={"#compare/" + rows[0].id + "/" + runner.id}>
              <span>
                {rows[0].name} / {runner.name}
              </span>
              <b>{gap === 0 ? "Tied for first" : roundedZero ? "Compare" : displayGap + " gap"} ↗</b>
            </a>
          )}
          {featured && (
            <div className="rank-race" data-swap={fresh}>
              <strong>
                #{rows[0].rank} {rows[0].name} · {formatExtraStat(rows[0].value, metric.unit)} · {rows[0].matches}{" "}
                games
              </strong>
              {mine ? (
                <span>
                  You · {before && before.rank !== mine.rank ? <b>#{before.rank} → </b> : !before ? "New · " : ""}#
                  {mine.rank} · {mine.matches} games{" "}
                  {target
                    ? " · gap " + formatExtraStat(Math.abs(target.value - mine.value), metric.unit)
                    : " · leading"}
                </span>
              ) : (
                duel && (
                  <span>
                    Closest · {duel.a.name} / {duel.b.name} ·{" "}
                    {duel.gap ? formatExtraStat(duel.gap, metric.unit) + " apart" : "tied"}
                  </span>
                )
              )}
              <small>Since last eligible match · filters recalculate places</small>
            </div>
          )}
          {mine && !featured && (
            <a className="my-rank" href={"#player/" + mine.id}>
              You · #{mine.rank} · {formatExtraStat(mine.value, metric.unit)}{" "}
              {target &&
                " · " +
                  formatExtraStat(Math.abs(target.value - mine.value), metric.unit) +
                  " behind #" +
                  target.rank}
            </a>
          )}
          {!compact && rows.length > 3 && (
            <details className="leaderboard-more">
              <summary>
                More players <span>({rows.length - 3})</span>
              </summary>
              <Rankings maximum={maximum} rows={rows.slice(3)} metric={metric} />
            </details>
          )}
        </>
      ) : (
        <p className="leaderboard-card__empty">No recorded values yet.</p>
      )}
    </article>
  );
}
