import { playerImpact, type ImpactEvent } from "./player-impact";
import { ImpactPicker, ImpactMoments } from "./PlayerImpact";
import { roundClock } from "../../replay/clock";
import { normalizeDemoName } from "../../replay/review";
import { useMemo, useState, useEffect } from "react";
import { CaretLeftIcon, CaretRightIcon, PlayIcon, PauseIcon, FilmStripIcon } from "@phosphor-icons/react";
import type { ReviewRound } from "../../data/match-review";
import type { TeamMatch } from "../../data/team-match";
import { loadTeamHistory } from "../../data/team-history";
import { useResource } from "../../data/use-resource";
import { roundInsights, roundMomentLink, type RoundEvidence } from "../../replay/round-insights";
import type { PublishedHighlight } from "../../replay/videos";
import type { Round } from "../../replay/review";
import { players } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";
import { forecast } from "./forecast";
import { roundOdds } from "./probability";
import { chapters, roundHeadline, chapterMoment, type StorySelection } from "./storyline";
import "./round-chart.css";

type Props = {
  id: string;
  summary?: TeamMatch;
  rounds: ReviewRound[];
  evidence: readonly RoundEvidence[];
  own?: number;
  other?: number;
  onFollow: () => void;
  selected?: StorySelection;
  select: (selection: StorySelection) => void;
  clips: PublishedHighlight[];
  map?: string;
  replay?: Round[];
  lineup: { steam64_id: string; name: string }[];
};
const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(1) + " pp";
const pct = (value: number) => value.toFixed(1) + "%";
export function RoundChart({
  id,
  summary,
  rounds,
  evidence,
  own,
  other,
  onFollow,
  selected,
  select,
  clips,
  map,
  replay,
  lineup,
}: Props) {
  const { data, loading } = useResource(loadTeamHistory);
  const prior = useMemo(
    () => (data && !data.incomplete && summary ? forecast(data.matches, summary) : null),
    [data, summary],
  );
  const initial = prior?.win ?? 50;
  const points = useMemo(() => roundOdds(rounds, initial, own, other), [rounds, initial, own, other]);
  const moments = useMemo(() => roundInsights(evidence, rounds).moments, [evidence, rounds]);
  const tracks = useMemo(
    () => playerImpact(replay ?? [], rounds, evidence, lineup),
    [replay, rounds, evidence, lineup],
  );
  const track = tracks.find((t) => t.player.steamId === selected?.impact);
  const impact = track?.player.steamId;
  const available = track
    ? clips.filter((c) => normalizeDemoName(c.player) === normalizeDemoName(track.player.name))
    : clips;
  const filmed = new Set(available.map((c) => c.round));
  const picks = points ? chapters(points, moments, filmed) : [];
  const [playing, play] = useState(false);
  const count = points?.length ?? 0;
  const current = selected && selected.round <= count ? selected.round : (picks[0]?.round ?? 0);
  const impactEvents = track?.events.filter((e) => e.round === current) ?? [];
  const event = impactEvents[selected?.event ?? 0] ?? impactEvents[0];
  const sequence = track?.events;
  const eventIndex = event && sequence ? sequence.indexOf(event) : -1;
  const nextEvent = sequence?.[eventIndex + 1];
  const nextRound = nextEvent?.round;
  const nextIndex =
    sequence && nextEvent ? sequence.filter((e) => e.round === nextRound).indexOf(nextEvent) : undefined;
  const totalEvents = sequence?.length ?? 0;
  function jump(n: number, kind?: StorySelection["kind"]) {
    play(false);
    select({ round: n, kind, impact });
  }
  useEffect(() => {
    if (!playing || !count) return;
    const stop = () => play(false);
    const timer = setTimeout(() => {
      if (totalEvents && !nextRound) {
        stop();
        return;
      }
      if (nextRound != null) {
        select({ round: nextRound, impact, event: nextIndex });
        if (eventIndex + 2 >= totalEvents) stop();
        return;
      }
      if (current + 1 >= count) stop();
      select({ round: Math.min(count, current + 1), impact });
    }, 1800);
    document.addEventListener("visibilitychange", stop);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [playing, current, count, select, impact, nextRound, nextIndex, totalEvents, eventIndex]);
  if (!points)
    return (
      <p id="match-storyline" tabIndex={-1} className="match-review__legend">
        Win probability needs a consistent round history and score.
      </p>
    );
  const p = points[current - 1];
  const kind = selected?.round === current ? selected.kind : undefined;
  function chooseEvent(e: ImpactEvent) {
    play(false);
    select({ round: e.round, impact, event: track?.events.filter((item) => item.round === e.round).indexOf(e) });
  }
  const moment = track ? event : chapterMoment(moments, current, kind);
  const footage = available.filter((c) => c.round === current);
  const person =
    track?.player.name ?? (moment?.kind === "clutch" ? moment.detail : !moment ? footage[0]?.player : undefined);
  const player = person && players.find((m) => m.name.toLowerCase() === person.toLowerCase());
  const playable = replay?.some((r) => r.number === current && (r.hasMotion || r.motion));
  const x = (n: number) => (100 * n) / count;
  const path = "M0 " + (100 - initial) + points.map((q) => " L" + x(q.round) + " " + (100 - q.after)).join("");
  const base = "#review-" + id;
  const tied = own != null && own === other;
  return (
    <section id="match-storyline" tabIndex={-1} className="probability-panel" aria-labelledby="story-heading">
      <header>
        <div>
          <h2 id="story-heading">Match storyline</h2>
          <small>
            {loading
              ? "Loading prior games…"
              : prior
                ? "Started at " + initial + "% · " + prior.sample + " prior games"
                : "Even start · limited history"}
          </small>
        </div>
        <button
          className="story-play"
          onClick={() => {
            if (!playing && totalEvents) {
              if (!event || !nextEvent) select({ round: sequence![0].round, impact, event: 0 });
            } else if (!playing && (selected == null || current === count)) select({ round: 0, impact });
            play(!playing);
          }}
        >
          {playing ? (
            <PauseIcon weight="fill" aria-hidden="true" />
          ) : (
            <PlayIcon weight="fill" aria-hidden="true" />
          )}
          {totalEvents ? (playing ? "Pause plays" : "Play moments") : playing ? "Pause story" : "Play story"}
        </button>
      </header>
      {!!tracks.length && (
        <ImpactPicker
          tracks={tracks}
          active={track}
          choose={(t) => {
            play(false);
            const best =
              t?.events.find((e) => e.kind === "Clutch") ??
              t?.events.find((e) => e.kind === "Multikill") ??
              t?.events[0];
            select({
              round: best?.round ?? current,
              impact: t?.player.steamId,
              event: best ? t?.events.filter((e) => e.round === best.round).indexOf(best) : undefined,
            });
          }}
        />
      )}
      <div className="story-grid" data-impact={!!track}>
        <div className="story-graph">
          <div className="story-label">
            <h3>Match win probability</h3>
            <b>{pct(p?.after ?? initial)}</b>
          </div>
          <div className="odds-plot" data-playing={playing}>
            {[100, 75, 50, 25, 0].map((y) => (
              <span key={y} style={{ top: 100 - y + "%" }}>
                {y}%
              </span>
            ))}
            {points
              .filter(
                (q) =>
                  (q.round === 12 || (q.round >= 24 && q.round % 6 === 0)) && q.round < count && x(q.round) < 94,
              )
              .map((q) => (
                <i key={q.round} style={{ left: x(q.round) + "%" }}>
                  {q.round === 12 ? "Half" : "OT"}
                </i>
              ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d={path} fill="none" stroke="#537980" vectorEffect="non-scaling-stroke" strokeWidth="2.5" />
              <g className="story-progress" style={{ clipPath: "inset(0 " + (100 - x(current)) + "% 0 0)" }}>
                <path d={path + " L100 100 H0 Z"} fill="currentColor" opacity=".15" />
                <path
                  d={path}
                  fill="none"
                  stroke="currentColor"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="2.8"
                  pathLength="1"
                />
              </g>
            </svg>
            <b style={{ left: x(current) + "%" }} />
            {points.map((q) => (
              <em
                key={q.round}
                data-win={q.won}
                data-active={q.round === current}
                data-clip={filmed.has(q.round)}
                data-impact={track?.events.some((e) => e.round === q.round)}
                data-future={q.round > current}
                style={{ left: x(q.round) + "%", top: 100 - q.after + "%" }}
              />
            ))}
            <input
              aria-label="Inspect round"
              aria-valuetext={
                p
                  ? "Round " +
                    current +
                    ", " +
                    pct(p.after) +
                    " win chance" +
                    (event ? ", " + person + " " + event.title : "")
                  : "Start, " + initial + "% win chance"
              }
              type="range"
              min={0}
              max={count}
              value={current}
              onPointerDown={() => play(false)}
              onChange={(e) => jump(+e.target.value)}
            />
          </div>
          <div className="odds-axis">
            <span>Start</span>
            <span>
              {track ? "Gold · " + person : "Tap or drag"}
              {filmed.size ? " · ◆ Clip" : ""}
            </span>
            <span>R{count}</span>
          </div>
          {track && <ImpactMoments track={track} active={event} choose={chooseEvent} />}
        </div>
        <div className="story-card" style={{ backgroundImage: "url(" + mapPhoto(map) + ")" }}>
          <div className="story-step">
            <button aria-label="Previous storyline round" disabled={!current} onClick={() => jump(current - 1)}>
              <CaretLeftIcon />
            </button>
            <b>{current ? "Round " + current + " / " + count : "Match start"}</b>
            <button
              aria-label="Next storyline round"
              disabled={current === count}
              onClick={() => jump(current + 1)}
            >
              <CaretRightIcon />
            </button>
          </div>
          <div className="story-frame" aria-atomic="true" aria-live={playing ? "off" : "polite"}>
            {player && <img key={impact ?? current} {...portrait(player)} alt="" />}
            <div>
              <small data-win={p?.won}>
                {p
                  ? [p.side, p.won ? "Won" : "Lost", signed(p.change)].filter(Boolean).join(" · ")
                  : "Opening odds"}
              </small>
              {track && (
                <b className="impact-tag">
                  {track.player.name} {event && " · " + roundClock(event.ms)}
                </b>
              )}
              <strong key={current}>{p ? p.a + "–" + p.b : "0–0"}</strong>
              <h4 key={event?.kind}>{moment?.title ?? (p ? roundHeadline(p, points) : "Match start")}</h4>
              <span>
                {track
                  ? (event?.detail ?? (footage.length ? "On film" : "No featured moment"))
                  : (moment?.detail ??
                    (person
                      ? person + " · On film"
                      : p
                        ? pct(p.before) + " → " + pct(p.after) + " win chance"
                        : pct(initial) + " win chance"))}
              </span>
            </div>
          </div>
          <div
            className="story-actions"
            onClick={(e) => {
              if ((e.target as Element).closest("a") && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                if (event) chooseEvent(event);
                else jump(current, kind);
                onFollow();
              }
            }}
          >
            {p && playable && (
              <>
                <a href={moment ? roundMomentLink(id, current, moment.ms) : base + "/rounds/" + current}>
                  <PlayIcon weight="fill" aria-hidden="true" />
                  Watch R{current}
                </a>
                <a href={base + "/rounds/" + current + "?breakdown=1"}>Breakdown</a>
              </>
            )}
            {footage.length > 0 && (
              <a
                href={
                  base +
                  "/highlights?round=" +
                  current +
                  (track ? "&player=" + encodeURIComponent(footage[0].player) : "")
                }
              >
                <FilmStripIcon aria-hidden="true" />
                {footage.length} {footage.length === 1 ? "clip" : "clips"}
              </a>
            )}
            {!p && <button onClick={() => jump(1)}>First round →</button>}
            {p && !playable && !footage.length && <small>No replay for this round</small>}
          </div>
        </div>
      </div>
      {!track && (
        <div className="odds-picks" role="group" aria-label="Key rounds">
          {picks.map((choice) => (
            <button
              key={choice.title}
              aria-pressed={choice.round === current && choice.kind === kind}
              onClick={() => jump(choice.round, choice.kind)}
            >
              <b>R{choice.round}</b> {choice.title}
            </button>
          ))}
        </div>
      )}
      <details>
        <summary>How to read this chart</summary>
        {p && (
          <p>
            R{current} · {pct(p.before)} → {pct(p.after)} win chance. Had we {p.won ? "lost" : "won"} instead ·{" "}
            {pct(p.alternate)}.
          </p>
        )}
        {track && (
          <p>
            Gold rings mark this player’s rounds. Select a total to cycle through its moments. Multikills count
            rounds with two or more enemy kills. Clutches require a recorded 1v2 or harder win. Events can overlap.
            The line shows team odds.
          </p>
        )}
        Green dots mark round wins, coral dots mark losses and diamonds mark filmed rounds. Changes are percentage
        points (pp). The estimate uses opening odds and score alone, with a constant round chance, first to 13 and
        three-round overtime halves. Gear and individual plays are context only. Draws are excluded.
      </details>
      {tied && <p>Match drawn. Odds assume play continues to a decisive result.</p>}
    </section>
  );
}
