import { useEffect, useRef, type CSSProperties } from "react";
import { formatDate, formatGameMode, formatLeetifyRating, mapLabel } from "../../data/match-format";
import { matchTeams, teamPlayers, rosterIds, type TeamMatch } from "../../data/team-match";
import { players } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";
import type { ScoreboardPlayer } from "../../data/match-scoreboard";

const member = (row?: ScoreboardPlayer) => players.find((p) => p.steamId === row?.steam64_id);
function squad(match: TeamMatch) {
  const { main } = matchTeams(match);
  return (main ? teamPlayers(match, main.team_number) : match.stats).filter((p) => rosterIds.has(p.steam64_id));
}
export function MatchArena({ games, jump }: { games: TeamMatch[]; jump: (id: string) => void }) {
  const latest = games.slice(0, 10);
  const form = latest.map((game) => {
    const { main, opponent, outcome } = matchTeams(game);
    return { game, outcome, margin: main && opponent ? main.score - opponent.score : null };
  });
  const wins = form.filter((g) => g.outcome === "Win").length;
  const losses = form.filter((g) => g.outcome === "Loss").length;
  const known = form.filter((g) => g.margin !== null);
  const best = known
    .flatMap(({ game }) =>
      squad(game).flatMap((row) =>
        row.leetify_rating == null ? [] : [{ game, row, rating: row.leetify_rating }],
      ),
    )
    .sort((a, b) => b.rating - a.rating)[0];
  const star = member(best?.row);
  return (
    <div
      className="banner"
      style={
        {
          "--scene": "url(" + mapPhoto(best?.game.map_name ?? games[0]?.map_name ?? "de_mirage") + ")",
        } as CSSProperties
      }
    >
      <div className="mx-width">
        <div className="intro">
          <small>
            ✦&emsp;Nupix
            {latest.length > 0 &&
              "\u3000 /\u3000 Last " + latest.length + (latest.length === 1 ? " game" : " games")}
          </small>
          <h1 id="matches-title" aria-label="Recent matches">
            Matches
          </h1>
          {!!known.length && (
            <div className="record">
              <b>
                {wins} {wins === 1 ? "win" : "wins"}
              </b>
              &emsp;/&emsp;
              <strong>
                {losses} {losses === 1 ? "loss" : "losses"}
              </strong>
              &emsp;/&emsp;{Math.round((wins * 100) / known.length)}% WR
            </div>
          )}
        </div>
        {best && star && (
          <>
            <div className="cover">
              <img {...portrait(star)} alt="" />
            </div>
            <a className="ribbon" href={"#review-" + best.game.id + "/stats?player=" + star.steamId}>
              <small>★&emsp;Best rating&emsp; /&emsp; {mapLabel(best.game.map_name)}</small>
              <h3>
                {star.name}&emsp;{formatLeetifyRating(best.rating)}
              </h3>
            </a>
          </>
        )}
        {form.length > 0 && (
          <div className="graph">
            <div className="mx-flex">
              <h3>Round margin</h3>
              <small>Newest →</small>
            </div>
            <div className="bars">
              {form.reverse().map(({ margin, game }, i) => {
                const label = margin == null ? "?" : (margin > 0 ? "+" : "") + margin;
                const title =
                  mapLabel(game.map_name) +
                  " · " +
                  formatDate(game.finished_at) +
                  " · " +
                  (margin == null ? "Pending" : label + " rounds");
                return (
                  <button
                    key={game.id}
                    aria-label={title}
                    title={title}
                    data-val={label}
                    className={(margin ?? 0) >= 0 ? "up" : "down"}
                    style={
                      {
                        "--c": margin == null || !margin ? "var(--y)" : margin > 0 ? "var(--m)" : "var(--r)",
                        "--v": Math.min(Math.abs(margin ?? 0), 12),
                        "--d": i * 65 + "ms",
                      } as CSSProperties
                    }
                    onClick={() => jump(game.id)}
                  >
                    <span />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
export function MatchPoster({
  match,
  row,
  top,
  run,
}: {
  match: TeamMatch;
  row?: ScoreboardPlayer;
  top: boolean;
  run: number;
}) {
  const { main, opponent, outcome } = matchTeams(match);
  const star = member(row);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        node.classList.toggle("in-view", entry.isIntersecting);
        if (entry.isIntersecting) node.classList.add("reveal");
      },
      { threshold: 0.08 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [run]);
  return (
    <div key={run} ref={ref} className="mx-stage">
      <div className="tile" style={{ "--map": "url(" + mapPhoto(match.map_name) + ")" } as CSSProperties}>
        <div className="blast" />
        <div className="orb" />
        <div className="sparks" aria-hidden>
          {Array.from({ length: 17 }, (_, j) => (
            <u
              key={j}
              style={{ left: ((j * 43) % 99) + "%", top: ((j * 23) % 97) + "%", animationDelay: -j * 0.37 + "s" }}
            />
          ))}
        </div>
        {star && (
          <div className="billboard">
            <img key={star.steamId} {...portrait(star)} alt="" />
          </div>
        )}
        <a
          href={"#review-" + match.id}
          className="result fixture-map"
          aria-label={mapLabel(match.map_name) + " " + formatDate(match.finished_at)}
        >
          <small>
            {formatDate(match.finished_at)}&emsp;/&emsp;{formatGameMode(match.data_source)}
          </small>
          <h2>{mapLabel(match.map_name)}</h2>
          <div className="points">
            {main && opponent ? (
              <>
                <b>{main.score}</b>
                <sub>–</sub>
                {opponent.score}
              </>
            ) : (
              "—"
            )}
          </div>
          <em>
            {outcome === "Win"
              ? "Victory"
              : outcome === "Loss"
                ? "Defeat"
                : outcome === "Draw"
                  ? "Draw"
                  : "Pending"}
          </em>
        </a>
        {row && (
          <div key={row.steam64_id} className="badge" aria-live="polite">
            <small>
              {row.leetify_rating == null
                ? (row.total_kills ?? "—") + " kills"
                : (top ? "★\u3000Top rating" : "◆\u3000Rating") +
                  "\u3000/\u3000" +
                  formatLeetifyRating(row.leetify_rating)}
            </small>
            <h3>{star?.name ?? row.name}</h3>
          </div>
        )}
      </div>
    </div>
  );
}
export function PlayLine({ rows }: { rows: ScoreboardPlayer[] }) {
  if (!rows.length) return null;
  const name = (p: ScoreboardPlayer) => member(p)?.name ?? p.name;
  const ace = rows.find((p) => p.multi5k);
  const four = rows.filter((p) => p.multi4k);
  const triple = rows.filter((p) => p.multi3k).sort((a, b) => (b.multi3k ?? 0) - (a.multi3k ?? 0))[0];
  const max = Math.max(...rows.map((p) => p.total_kills));
  const leaders = rows.filter((p) => p.total_kills === max).sort((a, b) => (b.dpr ?? 0) - (a.dpr ?? 0));
  const sum = (stat: "total_kills" | "total_assists") => rows.reduce((n, row) => n + row[stat], 0);
  const text = ace
    ? name(ace) +
      " scored an ace." +
      (four.length === 2 ? " " + four.map(name).join(" and ") + " each picked up a 4K." : "")
    : four.length
      ? name(four[0]) + " secured a four-kill round."
      : leaders.length === 2
        ? leaders.map(name).join(" and ") + " tied for the lead with " + max + " kills each."
        : triple
          ? name(triple) +
            " landed " +
            (triple.multi3k === 1 ? "a triple kill" : triple.multi3k + " triple kills") +
            (triple.flash_assist
              ? " and " + triple.flash_assist + " flash " + (triple.flash_assist === 1 ? "assist" : "assists")
              : "") +
            "."
          : name(leaders[0]) + " recorded " + max + " kills.";
  return (
    <>
      <div className="ins">
        <b>{ace ? "★\u3000Ace" : "✦\u3000Key play"}</b>
        <span>{text}</span>
      </div>
      <div className="totals">
        {sum("total_kills")} <small>kills</small>&emsp;{sum("total_assists")} <small>assists</small>
      </div>
    </>
  );
}
