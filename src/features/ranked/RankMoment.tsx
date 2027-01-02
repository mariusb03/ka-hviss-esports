import { useMemo, useRef, useState, useEffect, type CSSProperties } from "react";
import type { TeamHistory } from "../../data/team-history";
import type { Player } from "../../data/players";
import { ids } from "../../data/hub";
import { mapLabel } from "../../data/match-format";
import { portrait } from "../../data/stage";
import { Crest } from "./Crest";
import { colors } from "./colors";
import { skill, placements } from "./progression";
import { seasons, monthOf, threshold, divisions } from "./ladder";
import { movement } from "./movement";
import "./moment.css";
import { useUnread, mark } from "./inbox-state";

type Change = NonNullable<ReturnType<typeof movement>>;
const link = (player: Player, month: string) => "#hub?tab=ranked&contender=" + player.steamId + "&month=" + month;
const names = (list: Player[]) => list.map((p) => p.name).join(", ");

function Alert({ change, player, month }: { change: Change; player: Player; month: string }) {
  const key = ["nupix:rank-alert", player.steamId, month, change.game.key].join(":");
  if (!useUnread([key])) return null;
  return (
    <aside className="rm-alert" role="status">
      <img {...portrait(change.lost[0])} alt="" />
      <div>
        <strong>
          {names(change.lost)} moved ahead of {player.name}
        </strong>
        <span>
          #{change.prior} → #{change.rank} after {mapLabel(change.game.map ?? "Match")} ·{" "}
          <a href={link(player, month)}>View ladder ↗</a>
        </span>
      </div>
      <button
        aria-label="Dismiss rank notification"
        onClick={() => {
          mark([key]);
        }}
      >
        ×
      </button>
    </aside>
  );
}
function Card({
  change,
  player,
  month,
  partial,
  home,
}: {
  change: Change;
  player: Player;
  month: string;
  partial: boolean;
  home: boolean;
}) {
  const [run, replay] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
          el.dataset.visible = "true";
          observer.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { before, after, prior, rank, lost, passed } = change;
  const promoted = !!before && after.tier > before.tier;
  const top = after.tier === divisions.length - 1;
  const battle = !top && after.points === threshold;
  const from = before?.points ?? 0;
  const max = top ? Math.max(after.points, from, threshold) : threshold;
  const delta = after.points - from;
  const headline = promoted
    ? "Promotion!"
    : battle && after.battle && after.result !== "D"
      ? "Series · " +
        after.series.filter((r) => r === "W").length +
        "–" +
        after.series.filter((r) => r === "L").length
      : after.event;
  const countable = !battle && !after.battle && delta !== 0;
  const note = passed.length
    ? "Moved ahead of " + names(passed)
    : lost.length
      ? "Passed by " + names(lost)
      : !prior
        ? "First ranked game"
        : battle
          ? "Next division · " + divisions[after.tier + 1]
          : top
            ? "Top division"
            : threshold - after.points + " RP to promotion battle";
  return (
    <section
      ref={ref}
      className="rm-card"
      aria-label="Ranked match result"
      data-promoted={promoted}
      style={{ "--metal": colors[after.tier] } as CSSProperties}
    >
      <div className="rm-scene" key={run}>
        {promoted && (
          <div className="rm-sparks" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    "--angle": i * 18 + "deg",
                    "--distance": 60 + (i % 4) * 32 + "px",
                    "--delay": 0.28 + (i % 5) * 0.06 + "s",
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
        <div className="rm-badge">
          <Crest tier={after.tier} />
        </div>
        <div className="rm-copy">
          <small>
            {home && "After match · "}
            {player.name} / {divisions[after.tier]} · {month}
          </small>
          <div>
            <strong data-down={delta < 0 && !promoted}>
              {countable ? (
                <>
                  <span className="sr-only">{headline}</span>
                  <i
                    className="rm-count"
                    aria-hidden="true"
                    style={{ "--gain": Math.abs(delta) } as CSSProperties}
                  >
                    {delta > 0 ? "+" : "−"}
                  </i>
                </>
              ) : (
                headline
              )}
            </strong>
            <b>
              {prior && prior !== rank ? "#" + prior + " → " : ""}#{rank}
            </b>
          </div>
          <span>{note}</span>
        </div>
        <div className="rm-meter">
          <b>
            {promoted
              ? divisions[before.tier] + " → " + divisions[after.tier]
              : from + " → " + after.points + " RP"}
          </b>
          {battle ? (
            <div className="rm-pips">
              {[0, 1, 2].map((i) => (
                <i key={i}>{after.series[i] ?? "·"}</i>
              ))}
            </div>
          ) : (
            <div className="rm-track">
              <i style={{ "--start": promoted ? 0 : from / max, "--end": after.points / max } as CSSProperties} />
            </div>
          )}
          {partial && <span>Provisional history</span>}
        </div>
      </div>
      <div className="rm-actions">
        <button
          onClick={() => {
            if (ref.current) ref.current.dataset.visible = "true";
            replay(run + 1);
          }}
          aria-label="Replay rank animation"
        >
          ↻
        </button>
        {home && <a href={"#review-" + change.game.id + "/debrief?player=" + player.steamId}>Debrief ↗</a>}
        <a href={link(player, month)}>Ladder ↗</a>
      </div>
    </section>
  );
}

export default function RankMoment({
  data,
  player,
  match,
  notify,
  viewer,
  home = false,
}: {
  data: TeamHistory;
  player?: Player;
  match?: string;
  viewer?: Player;
  notify?: Player;
  home?: boolean;
}) {
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    if (!notify && !viewer) return;
    const timer = setInterval(() => tick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [notify, viewer]);
  const { season, change, alert, current, standing } = useMemo(() => {
    const game = match && data.matches.find((g) => ids(g).includes(match));
    const month = game && monthOf(Date.parse(game.finishedAt));
    const list = seasons(data.matches, now);
    const season = list.find((s) => s.month === month);
    return {
      season,
      current: list[0],
      standing: viewer && list[0].board.find((row) => row.player.steamId === viewer.steamId),
      change: player && match && season && movement(season, player.steamId, match),
      alert: notify && data.live && !data.incomplete ? movement(list[0], notify.steamId) : undefined,
    };
  }, [data, match, now, player, notify, viewer]);
  const [expanded, expand] = useState(false);
  const placed = standing ? skill(current.board).find((r) => r.player === standing.player) : undefined;
  if (!change && !alert && !standing) return null;
  return (
    <div className="rm">
      {standing && (
        <a
          className="rm-season"
          href={link(standing.player, current.month)}
          style={{ "--metal": colors[standing.tier] } as CSSProperties}
        >
          {standing.rank > 0 ? (
            <Crest tier={standing.tier} />
          ) : (
            <svg
              width="54"
              height="58"
              viewBox="0 0 60 64"
              fill="none"
              stroke="#76efd9"
              strokeWidth="3"
              aria-hidden="true"
            >
              <path d="M4 5h52v32L30 60 4 37Z" />
              <path d="M14 17h32M14 26l16 14 16-14" strokeWidth="6" />
            </svg>
          )}
          <span>
            <small>
              {new Date(current.month + "-01T12:00Z").toLocaleDateString("en-GB", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
              &emsp; /&emsp; Current season
              {data.incomplete || !data.live ? " · Provisional" : ""}
            </small>
            <strong>
              {standing.player.name}
              {standing.rank ? " · " : " "}
              <span>{standing.rank ? "#" + standing.rank + " " + divisions[standing.tier] : "Unranked"}</span>
            </strong>
          </span>
          <span>
            {standing.rank ? (
              <>
                <b>{standing.points} RP</b>
                <small>{standing.playoff ? "Promotion series" : "In division"}</small>
              </>
            ) : (
              (data.incomplete || !data.live) && <small>Limited history</small>
            )}
          </span>
          <span className="od-placement">
            <small>
              Skill placements&emsp; /&emsp; {Math.min(placements, placed?.games ?? 0)} of {placements}
            </small>
            <span>
              {Array.from({ length: placements }, (_, i) => (
                <i key={i} data-filled={i < (placed?.games ?? 0)} />
              ))}
            </span>
          </span>
          <span className="od-mint">Season standings&emsp;↗</span>
        </a>
      )}
      {alert && notify && (
        <Alert key={notify.steamId + alert.game.key} player={notify} month={monthOf(now)} change={alert} />
      )}
      {home && standing && player && change && season && (
        <button
          className="od-rank-toggle"
          aria-label="Match rank details"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {expanded ? "−" : "+"}
        </button>
      )}
      {(!home || !standing || expanded) && player && change && season && (
        <Card
          key={player.steamId + change.game.key}
          home={home}
          change={change}
          player={player}
          month={season.month}
          partial={data.incomplete || !data.live}
        />
      )}
    </div>
  );
}
