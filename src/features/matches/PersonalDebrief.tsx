import { MapRun } from "../../components/MapRun";
import { RankMoment } from "../ranked";
import { type CSSProperties, useState } from "react";
import competition from "virtual:nupix-replay-competition";
import { players } from "../../data/players";
import { identity } from "../../data/identity";
import { mapPhoto, portrait } from "../../data/stage";
import { formatLeetifyRating, mapLabel } from "../../data/match-format";
import { loadTeamHistory } from "../../data/team-history";
import { useResource } from "../../data/use-resource";
import { lookupReplayRow } from "../../data/extra-match-stats";
import type { ScoreboardPlayer } from "../../data/match-scoreboard";
import type { ReviewRound } from "../../data/match-review";
import type { TeamMatch } from "../../data/team-match";
import type { Round } from "../../replay/review";
import { roundMomentLink, type RoundEvidence } from "../../replay/round-insights";
import { forecast } from "./forecast";
import { playerImpact } from "./player-impact";
import { ids } from "../../data/hub";
import { enrich, form, mission, partner, previous, tape } from "./debrief";
import "./personal-debrief.css";

type Props = {
  id: string;
  requested?: string;
  rows: ScoreboardPlayer[];
  lineup: ScoreboardPlayer[];
  rounds: ReviewRound[];
  replay?: Round[];
  evidence: readonly RoundEvidence[];
  summary?: TeamMatch;
  map?: string;
  own?: number;
  other?: number;
  oriented: boolean;
  loading: boolean;
};
const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(1);
function Trend({ values }: { values: number[] }) {
  const min = Math.min(...values),
    range = Math.max(...values) - min;
  const points = values.map((v, i) => [
    4 + (132 * i) / (values.length - 1),
    range ? 32 - (28 * (v - min)) / range : 18,
  ]);
  return (
    <svg viewBox="0 0 140 36" aria-hidden="true">
      <polyline
        points={points.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        pathLength="1"
      />
      <circle cx="136" cy={points.at(-1)![1]} r="3" fill="currentColor" />
    </svg>
  );
}
export default function PersonalDebrief({
  id,
  requested,
  rows,
  lineup,
  rounds,
  replay,
  evidence,
  summary,
  map,
  own,
  other,
  oriented,
  loading,
}: Props) {
  const { data, error, retry } = useResource(loadTeamHistory);
  const saved = identity();
  const roster = players.filter((p) => rows.some((r) => r.steam64_id === p.steamId));
  const p = roster.find((q) => q.steamId === requested) ?? roster.find((q) => q === saved) ?? roster[0];
  const steam = p.steamId,
    base = "#review-" + id;
  const current = data?.matches.find((g) => ids(g).includes(id));
  const line = enrich(rows.find((r) => r.steam64_id === steam)!, current);
  const home = oriented && lineup.some((r) => r.steam64_id === steam);
  const index = replay ? (competition[id] ?? []) : [];
  const demo = lookupReplayRow(line, index);
  const review = demo?.review;
  const past = data && !data.incomplete ? previous(data.matches, id, steam) : [];
  const metrics = form(line, past);
  const adr = metrics.find((m) => m.key === "dpr");
  const record = metrics.find((m) => m.best);
  const objective = mission(line);
  const last = past[0] && mission(past[0].stats);
  const progress = last && line[last.key];
  const mate = partner(line, rows, index);
  const duo = players.find((q) => q.steamId === mate?.mate.steam64_id);
  const estimate = data && !data.incomplete && summary ? forecast(data.matches, summary) : null;
  const track =
    home && replay ? playerImpact(replay, rounds, evidence, lineup).find((t) => t.player === p) : undefined;
  const plays = tape(
    track?.events ?? [],
    home ? (review?.untraded ?? []) : [],
    rounds,
    estimate?.win ?? 50,
    own,
    other,
  );
  const opening = demo ? demo.openingWins + demo.openingLosses : 0;
  const title = demo?.clutchWins
    ? "Last one standing"
    : record
      ? "Recent high · " + record.label
      : demo && demo.openingWins >= 3 && demo.openingWins > demo.openingLosses
        ? "First through the door"
        : (line.flash_assist ?? 0) >= 2
          ? "Setting up the squad"
          : adr?.delta != null && adr.delta > 0
            ? "Damage on the rise"
            : line.total_kills > line.total_deaths
              ? "Positive finish"
              : "Match report";
  const lead = demo?.clutchWins
    ? `${demo.clutchWins} clutch ${demo.clutchWins === 1 ? "win" : "wins"} with no teammates left alive.`
    : record
      ? `${record.now.toFixed(1)} ${record.label} beats the ${record.values.length} recorded values from the last ${past.length} appearances in this mode.`
      : title === "First through the door"
        ? `Won ${demo?.openingWins} of ${opening} opening duels.`
        : title === "Setting up the squad"
          ? `${line.flash_assist} flash assists helped teammates finish fights.`
          : adr?.delta != null
            ? `${adr.now.toFixed(1)} damage per round, ${signed(adr.delta)} against the previous ${adr.values.length} recorded games.`
            : `${line.total_kills ?? "—"} kills and ${line.total_assists ?? "—"} assists${map ? " on " + mapLabel(map) : ""}.`;
  return (
    <section className="personal-report" aria-label="Player debrief">
      <div className="pr-roster" aria-label="Choose a perspective" role="group">
        {roster.map((q) => (
          <a
            key={q.steamId}
            href={base + "/debrief?player=" + q.steamId}
            aria-current={p === q ? "page" : undefined}
          >
            <img {...portrait(q)} alt="" />
            {q.name}
            {saved === q ? " · You" : ""}
          </a>
        ))}
      </div>
      {saved && !roster.includes(saved) && !requested && (
        <p className="pr-away">
          {saved.name} has no stats in this match. Showing {p.name}.
        </p>
      )}
      <div className="pr-content" key={steam}>
        <div
          className="pr-hero"
          style={{
            backgroundImage: `linear-gradient(90deg,#06151f 8%,#071a24e8 52%,#06202566),url("${mapPhoto(map)}")`,
          }}
        >
          <span aria-hidden="true">{p.number}</span>
          <img {...portrait(p)} alt="" />
          <div>
            <small>
              {saved === p ? "Your debrief" : "Player debrief"} / {p.name}
            </small>
            <h2>{title}</h2>
            <p>{lead}</p>
          </div>
          <dl>
            {[
              [
                "K / D / A",
                [line.total_kills, line.total_deaths, line.total_assists].map((n) => n ?? "—").join(" / "),
              ],
              ["ADR", line.dpr?.toFixed(1) ?? "—"],
              ["Leetify", formatLeetifyRating(line.leetify_rating)],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="pr-objective">
          <small>Next match · same mode</small>
          <h3>{objective?.title ?? "Pair up on first contact"}</h3>
          <p>{objective?.tip ?? "Agree on the entry and the trade before the first swing."}</p>
          {(!last || progress == null) && (
            <div>
              <b>{objective ? "Track next time" : "Practice cue"}</b>
              <span>
                {objective
                  ? "This target will be checked against the next recorded result in this mode."
                  : "Choose a partner and call the first angle together."}
              </span>
            </div>
          )}
          {last && progress != null && (
            <div data-hit={progress >= last.target}>
              <b>{progress >= last.target ? "✓ Previous target met" : "Previous target missed"}</b>
              <span>
                {last.title} · {Number(progress.toFixed(1))} / {last.target}
              </span>
              <a href={"#review-" + past[0].g.id + "/debrief?player=" + steam}>Previous debrief ↗</a>
            </div>
          )}
        </div>
        {data && !data.incomplete && current && (
          <MapRun games={data.matches} game={current} id={steam} name={p.name} />
        )}
        {data && <RankMoment data={data} match={id} player={p} />}
        <Film
          key={plays.map((v) => v.round).join(",")}
          plays={plays}
          id={id}
          loading={loading}
          available={!!replay && home}
          forecasted={!!estimate}
        />
        <div className="pr-notes">
          <small>Teamplay</small>
          {mate && duo ? (
            <>
              <h3>Trading with {duo.name}</h3>
              <p>
                Trade kills for each other · {p.name} {mate.mine} / {duo.name} {mate.theirs}
              </p>
            </>
          ) : (
            <p>{loading ? "Checking trade pairs…" : "No confirmed trade pair in this recording."}</p>
          )}
          {review && review.enemyDeaths > 0 && (
            <p>
              <b>
                {review.untraded.length} of {review.enemyDeaths}
              </b>{" "}
              deaths to enemies went untraded.{" "}
              {review.untraded.length ? "Review the spacing before contact." : "Each had a return kill."}
            </p>
          )}
          {demo && opening > 0 && (
            <p>
              Opening duels · {demo.openingWins} won / {demo.openingLosses} lost
            </p>
          )}
          <a href={base + "/stats?player=" + steam}>Full match stats ↗</a>
        </div>
        <section className="pr-form">
          <small>Form · up to 20 earlier appearances in this mode</small>
          {metrics.some((m) => m.avg != null) ? (
            <div>
              {metrics
                .filter((m) => m.avg != null)
                .map((m) => (
                  <article key={m.key} data-down={m.delta! < 0}>
                    <b>{m.label}</b>
                    <strong>{signed(m.delta!)}</strong>
                    <Trend values={[...m.values, m.now]} />
                    <span>
                      {m.now.toFixed(1)} vs {m.avg!.toFixed(1)} avg · {m.values.length} games
                    </span>
                  </article>
                ))}
            </div>
          ) : (
            <p>
              {!data && !error
                ? "Loading history…"
                : data?.incomplete || error
                  ? "History incomplete. Comparisons paused."
                  : "Need three earlier readings in this mode to show a trend."}
            </p>
          )}
          {error && (
            <button className="surface-button" onClick={retry}>
              Retry history
            </button>
          )}
          {data && !data.live && <p>Using saved history. Recent games may be missing.</p>}
        </section>
      </div>
    </section>
  );
}
function Film({
  plays,
  id,
  loading,
  available,
  forecasted,
}: {
  plays: ReturnType<typeof tape>;
  id: string;
  loading: boolean;
  available: boolean;
  forecasted: boolean;
}) {
  const [selected, set] = useState(0);
  const current = plays[selected] ?? plays[0];
  return (
    <section className="pr-film">
      <small>
        Film room · {plays.length} {plays.length === 1 ? "round" : "rounds"}
      </small>
      {current ? (
        <>
          <div className="pr-picks">
            {plays.map((v, i) => (
              <button key={v.round} aria-pressed={current === v} onClick={() => set(i)}>
                <b>R{v.round}</b>
                {v.kind}
              </button>
            ))}
          </div>
          <div key={current.round} className="pr-cut">
            <small>
              {current.side} · {current.won ? "Round won" : "Round lost"}
              {current.change != null ? " · " + signed(current.change) + " pp" : ""}
            </small>
            <h3>{current.title}</h3>
            <p>{current.detail}</p>
            <a href={roundMomentLink(id, current.round, current.ms - 4000)}>▶ Watch round {current.round}</a>
          </div>
          {current.before != null && current.after != null && (
            <div
              className="pr-shift"
              data-fell={current.after < current.before}
              style={{ "--from": current.before + "%", "--to": current.after + "%" } as CSSProperties}
            >
              <span>Before · {current.before}%</span>
              <span>After · {current.after}%</span>
              <div key={current.round}>
                <i />
              </div>
            </div>
          )}
          {current.change != null && (
            <p>
              Estimated team win chance · {forecasted ? "pre-match estimate" : "neutral 50% start"}. First clip
              shows the biggest swing among tracked plays. Changes in percentage points reflect the whole round.
            </p>
          )}
        </>
      ) : (
        <p>
          {loading
            ? "Finding replay moments…"
            : available
              ? "No verified standout plays or untraded deaths for this player."
              : "Personal rounds need a replay with a confirmed Nupix side."}
        </p>
      )}
    </section>
  );
}
