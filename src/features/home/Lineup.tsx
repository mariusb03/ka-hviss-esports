import { Trend } from "./Trend";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { loadRatings } from "../../data/feeds";
import { useResource } from "../../data/use-resource";
import { ratingText, tier, ratingSummary } from "./ratings";
import { RatingRange } from "./RatingRange";
import { players } from "../../data/players";
import { portrait } from "../../data/stage";
import { formatLeetifyRating, mapLabel } from "../../data/match-format";
import type { TeamMatch } from "../../data/team-match";

const labels = {
  premier: "CS Rating",
  total_kills: "Kills",
  dpr: "ADR",
  kd_ratio: "K/D",
  leetify_rating: "Leetify",
  recent: "Recent form",
};
type Metric = keyof typeof labels;
const valid = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export function Lineup({ game, history }: { game?: TeamMatch; history: TeamMatch[] }) {
  const { data, loading, error, retry } = useResource(loadRatings);
  const summary = ratingSummary(data);
  const [metric, setMetric] = useState<Metric>("premier");
  const [expanded, expand] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<Element, DOMRect>());
  useLayoutEffect(() => {
    const cards = Array.from(stage.current?.querySelectorAll("a") ?? []);
    const bounds = cards.map(
      (card) => new DOMRect(card.offsetLeft, card.offsetTop, card.offsetWidth, card.offsetHeight),
    );
    const animate =
      document.documentElement.dataset.reduce !== "true" && !matchMedia("(prefers-reduced-motion:reduce)").matches;
    const effects = cards.flatMap((card, i) => {
      const old = positions.current.get(card),
        now = bounds[i];
      positions.current.set(card, now);
      if (!old || !animate || old.width !== now.width) return [];
      const x = old.x - now.x,
        y = old.y - now.y;
      return x || y
        ? [
            card.animate([{ transform: "translate(" + x + "px," + y + "px)" }, { transform: "none" }], {
              duration: 390,
              easing: "cubic-bezier(.2,.8,.24,1)",
            }),
          ]
        : [];
    });
    return () => effects.forEach((e) => e.cancel());
  }, [metric, game]);
  const premier = metric === "premier";
  const recent = metric === "recent";
  const rows = players
    .map((player) => {
      const line = game?.stats.find((s) => s.steam64_id === player.steamId);
      const samples = history.map((m) => m.stats.find((s) => s.steam64_id === player.steamId)?.dpr).filter(valid);
      const profile = data?.find((r) => r.steamId === player.steamId);
      const raw = premier
        ? summary?.rated.find((r) => r.steamId === player.steamId)?.value
        : metric === "recent"
          ? samples.length
            ? samples.reduce((a, b) => a + b, 0) / samples.length
            : null
          : line?.[metric];
      return { player, line, profile, value: valid(raw) ? raw : null, count: samples.length };
    })
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  const values = rows.map((r) => r.value).filter(valid);
  const format = (n: number) =>
    metric === "leetify_rating"
      ? formatLeetifyRating(n)
      : Number(n.toFixed(metric === "kd_ratio" ? 2 : 1)).toString();
  return (
    <section className="squad" aria-label="Full lineup">
      <section aria-label="Squad comparison">
        <div className="od-hdr od-title">
          <h2>Full lineup</h2>
          {game ? (
            <button
              className="od-mode"
              aria-expanded={expanded}
              aria-label="Compare lineup stats"
              title="Compare lineup stats"
              onClick={() => expand(!expanded)}
            >
              {labels[metric]}
            </button>
          ) : (
            <span className="od-mode">CS Rating</span>
          )}
          <small className="od-end">Premier&emsp; /&emsp; Change over 10 rated matches</small>
        </div>
        {game && expanded && (
          <>
            <div className="lineup-switch" role="group" aria-label="Lineup metric">
              {(Object.keys(labels) as Metric[]).map((k) => (
                <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>
                  {labels[k]}
                </button>
              ))}
              <a href="#teams">Roster ↗</a>
            </div>
            <div className="lineup-context" aria-live="polite">
              <span>
                {premier
                  ? "Premier · change over up to 10 games"
                  : recent
                    ? "Mean ADR · " +
                      history.length +
                      (history.length === 1 ? " team game through " : " team games through ") +
                      mapLabel(game.map_name)
                    : mapLabel(game.map_name) + " · " + labels[metric]}
              </span>
              <strong>
                {premier
                  ? null
                  : values.length
                    ? "Squad avg " + format(values.reduce((a, b) => a + b, 0) / values.length)
                    : recent
                      ? "No recent ADR data"
                      : "No " + labels[metric] + " data"}
              </strong>
            </div>
          </>
        )}
        <div className="od-deck squad-stage" ref={stage}>
          {rows.map(({ player: p, line, value, count, profile }, index) => {
            const rating = summary?.rated.find((r) => r.steamId === p.steamId)?.value;
            const link =
              game && line && !recent && !premier
                ? "#review-" + game.id + "/stats?player=" + p.steamId
                : "#player/" + p.steamId;
            const lead =
              value !== null && value === values[0] && values.length > 1 && values.some((v) => v < value);
            return (
              <a
                key={p.steamId}
                className="od-card"
                href={link}
                data-lead={lead}
                data-tier={rating ? tier(rating) : undefined}
                style={{ "--delay": index * 0.22 + "s", animationDelay: index * 0.07 + "s" } as CSSProperties}
                onPointerMove={(e) => {
                  if (
                    e.pointerType === "mouse" &&
                    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
                    document.documentElement.dataset.reduce !== "true"
                  ) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty(
                      "--angle",
                      ((e.clientX - rect.left) / rect.width - 0.5) * 22 + "deg",
                    );
                  }
                }}
              >
                <div className="od-portrait">
                  <span className="od-no" aria-hidden="true">
                    {p.number}
                  </span>
                  <img className="od-photo" {...portrait(p)} alt="" />
                  <div className="od-dust" />
                </div>
                <div className="od-stats">
                  <div className="od-name" data-long={p.name.length > 10}>
                    {p.name}
                  </div>
                  <div className="od-big premier-tag" data-tier={rating ? tier(rating) : undefined}>
                    <span className="sr-only">Current Premier </span>
                    {rating ? ratingText(rating) : loading ? "…" : "—"}
                  </div>
                  {premier ? (
                    <Trend profile={profile} />
                  ) : (
                    game && (
                      <small>
                        {value === null
                          ? "—"
                          : format(value) +
                            (recent ? " · " + count + (count === 1 ? " game" : " games") : " " + labels[metric])}
                      </small>
                    )
                  )}
                </div>
              </a>
            );
          })}
        </div>
      </section>
      <RatingRange summary={summary} total={players.length} loading={loading} error={error} retry={retry} />
    </section>
  );
}
