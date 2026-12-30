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
}: Props) {
  const { data, loading } = useResource(loadTeamHistory);
  const prior = useMemo(
    () => (data && !data.incomplete && summary ? forecast(data.matches, summary) : null),
    [data, summary],
  );
  const initial = prior?.win ?? 50;
  const points = useMemo(() => roundOdds(rounds, initial, own, other), [rounds, initial, own, other]);
  const moments = useMemo(() => roundInsights(evidence, rounds).moments, [evidence, rounds]);
  const filmed = new Set(clips.map((c) => c.round));
  const picks = points ? chapters(points, moments, filmed) : [];
  const [playing, play] = useState(false);
  const count = points?.length ?? 0;
  const current = selected && selected.round <= count ? selected.round : (picks[0]?.round ?? 0);
  function jump(n: number, kind?: StorySelection["kind"]) {
    play(false);
    select({ round: n, kind });
  }
  useEffect(() => {
    if (!playing || !count) return;
    const stop = () => play(false);
    const timer = setTimeout(() => {
      if (current + 1 >= count) stop();
      select({ round: Math.min(count, current + 1) });
    }, 1800);
    document.addEventListener("visibilitychange", stop);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [playing, current, count, select]);
  if (!points)
    return (
      <p id="match-storyline" tabIndex={-1} className="match-review__legend">
        Win probability needs a consistent round history and score.
      </p>
    );
  const p = points[current - 1];
  const kind = selected?.round === current ? selected.kind : undefined;
  const moment = chapterMoment(moments, current, kind);
  const footage = clips.filter((c) => c.round === current);
  const person = moment?.kind === "clutch" ? moment.detail : !moment ? footage[0]?.player : undefined;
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
            if (!playing && (selected == null || current === count)) select({ round: 0 });
            play(!playing);
          }}
        >
          {playing ? (
            <PauseIcon weight="fill" aria-hidden="true" />
          ) : (
            <PlayIcon weight="fill" aria-hidden="true" />
          )}
          {playing ? "Pause story" : "Play story"}
        </button>
      </header>
      <div className="story-grid">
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
                data-future={q.round > current}
                style={{ left: x(q.round) + "%", top: 100 - q.after + "%" }}
              />
            ))}
            <input
              aria-label="Inspect round"
              aria-valuetext={
                p ? "Round " + current + ", " + pct(p.after) + " win chance" : "Start, " + initial + "% win chance"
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
            <span>Tap or drag{filmed.size ? " · ◆ Clip" : ""}</span>
            <span>R{count}</span>
          </div>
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
            {player && <img key={current} {...portrait(player)} alt="" />}
            <div>
              <small data-win={p?.won}>
                {p
                  ? [p.side, p.won ? "Won" : "Lost", signed(p.change)].filter(Boolean).join(" · ")
                  : "Opening odds"}
              </small>
              <strong key={current}>{p ? p.a + "–" + p.b : "0–0"}</strong>
              <h4>{moment?.title ?? (p ? roundHeadline(p, points) : "Match start")}</h4>
              <span>
                {moment?.detail ??
                  (person
                    ? person + " · On film"
                    : p
                      ? pct(p.before) + " → " + pct(p.after) + " win chance"
                      : pct(initial) + " win chance")}
              </span>
            </div>
          </div>
          <div
            className="story-actions"
            onClick={(e) => {
              if ((e.target as Element).closest("a") && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                jump(current, kind);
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
              <a href={base + "/highlights?round=" + current}>
                <FilmStripIcon aria-hidden="true" />
                {footage.length} {footage.length === 1 ? "clip" : "clips"}
              </a>
            )}
            {!p && <button onClick={() => jump(1)}>First round →</button>}
            {p && !playable && !footage.length && <small>No replay for this round</small>}
          </div>
        </div>
      </div>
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
      <details>
        <summary>How to read this chart</summary>
        {p && (
          <p>
            R{current} · {pct(p.before)} → {pct(p.after)} win chance. Had we {p.won ? "lost" : "won"} instead ·{" "}
            {pct(p.alternate)}.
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
