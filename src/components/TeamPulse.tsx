import { players } from "../data/players";
import { matchTeams, type TeamMatch } from "../data/team-match";
import { formatLeetifyRating, mapLabel } from "../data/match-format";

function split(games: TeamMatch[]) {
  const outcomes = games.map(matchTeams).filter((row) => row.main && row.opponent);
  const delta = outcomes.reduce((sum, row) => sum + row.main!.score - row.opponent!.score, 0);
  return { n: outcomes.length, wins: outcomes.filter((row) => row.outcome === "Win").length, delta };
}
export default function TeamPulse({ games }: { games: TeamMatch[] }) {
  const recent = games.slice(0, 8);
  const prior = games.slice(8, 16);
  const current = split(recent),
    before = split(prior);
  if (!current.n) return null;
  const daily = games.filter(
    (g) => new Date(g.finished_at).toDateString() === new Date(games[0].finished_at).toDateString(),
  );
  const best = daily
    .flatMap((game) =>
      game.stats.flatMap((row) => {
        const member = players.find((p) => p.steamId === row.steam64_id);
        return member && row.leetify_rating != null ? [{ member, rating: row.leetify_rating, game }] : [];
      }),
    )
    .sort((a, b) => b.rating - a.rating)[0];
  const comparable = current.n === 8 && before.n === 8;
  const change = (current.wins - before.wins) * 12.5;
  return (
    <details className="team-pulse">
      <summary>
        Team pulse · {current.wins} wins in {current.n} scored matches{" "}
        {comparable && (
          <span>
            {change > 0 ? "+" : ""}
            {change} pp vs previous 8
          </span>
        )}
      </summary>
      <div>
        <p>
          Average round margin <strong>{(current.delta / current.n).toFixed(1)}</strong>
          {comparable && " vs " + (before.delta / before.n).toFixed(1) + " previously"}. Win rate changes are in
          percentage points.
        </p>
        {best && (
          <a href={"#review-" + best.game.id + "/stats"}>
            Latest matchday leader · {best.member.name} · {formatLeetifyRating(best.rating)} Leetify on{" "}
            {mapLabel(best.game.map_name)} →
          </a>
        )}
      </div>
    </details>
  );
}
