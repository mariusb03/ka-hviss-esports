import calibration from "../replay/maps.json";
import { nukeFloor } from "../replay/motion";
import { mapPhoto } from "../data/stage";
import ScrollRow from "./ScrollRow";
import HistoryNotice from "./HistoryNotice";
import MapVeto from "../features/map-veto";
import { Draft } from "./Career";
import { useState } from "react";
import { matchRounds } from "virtual:nupix-replay-competition";
import { formatDate, mapLabel } from "../data/match-format";
import { useResource } from "../data/use-resource";

import { loadTeamHistory } from "../data/team-history";
import { buildTeamMapRecord } from "../data/team-map-record";
import { conversionKinds, conversionNames, roundInsights, roundMomentLink } from "../replay/round-insights";
import "./TeamReview.css";

const sample = 12;
const stats = ["overall", ...conversionKinds] as const;
const asPercent = (wins: number, rounds: number) => (rounds ? `${Math.round((wins * 100) / rounds)}%` : "—");

export default function MapPrep({ initialMap }: { initialMap?: string }) {
  const [selected, setSelected] = useState(initialMap ?? "");
  const { data, loading, error, retry } = useResource(loadTeamHistory);
  const history = data?.matches.filter(
    (match) => match.map && match.teamScore && match.mode !== "matchmaking_wingman",
  );
  const status = loading ? "loading" : error ? "error" : data?.live ? "current" : "archive";

  const maps = [...new Set(history?.flatMap((match) => (match.map ? [match.map] : [])))];
  const map = maps.includes(selected) ? selected : maps[0];
  const recent = history?.filter((match) => match.map === map).slice(0, sample) ?? [];
  const record = buildTeamMapRecord(recent)[0];
  const covered = recent.flatMap((game) => {
    const replayId = [game.id, ...(game.previousIds ?? [])].find((id) =>
      matchRounds[id]?.results.some((round) => round.side && round.winner),
    );
    const data = replayId ? matchRounds[replayId] : undefined;
    return replayId && data ? [{ id: replayId, game, ...roundInsights(data.evidence, data.results) }] : [];
  });
  const moments = covered
    .flatMap(({ id, game, moments }) => moments.map((moment) => ({ ...moment, id, game })))
    .sort((a, b) => b.priority - a.priority || b.game.finishedAt.localeCompare(a.game.finishedAt));
  const sides = (["T", "CT"] as const)
    .map((side) => ({
      side,
      ...covered.reduce(
        (sum, r) => ({
          wins: sum.wins + r.bySide[side].overall.wins,
          rounds: sum.rounds + r.bySide[side].overall.rounds,
        }),
        { wins: 0, rounds: 0 },
      ),
    }))
    .filter((s) => s.rounds)
    .sort((a, b) => a.wins / a.rounds - b.wins / b.rounds);
  const [choice, pick] = useState("");
  const focus = sides.find((s) => s.side === choice) ?? sides[0];
  const study =
    moments.find((m) => m.side === focus?.side && !m.won) ?? moments.find((m) => m.side === focus?.side);
  const plant = study && matchRounds[study.id]?.evidence.find((e) => e.number === study.round)?.plantAt;
  const bounds = calibration[map as keyof typeof calibration];
  const first = moments[0];
  const second =
    first &&
    (moments.find((moment) => moment.id !== first.id && moment.won !== first.won) ??
      moments.find((moment) => moment.id !== first.id) ??
      moments.find((moment) => moment.round !== first.round));
  const examples = [first, second].filter((moment) => moment !== undefined);

  return (
    <section className="review-library" aria-labelledby="map-prep-title">
      <a className="back-link" href="#match-list">
        ← Recent matches
      </a>
      <header className="review-library__heading">
        <h1 id="map-prep-title">Map prep</h1>
        <p>Check how Nupix has played each map before the next queue.</p>
      </header>
      {data && <HistoryNotice coverage={data.coverage} retry={retry} />}
      {status === "loading" && <p role="status">Loading map records…</p>}
      {status === "error" && (
        <div className="review-library-card">
          <p role="alert">Map records couldn’t load.</p>
          <button className="surface-button" type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {map && history && (
        <>
          <MapVeto
            games={history}
            maps={maps}
            map={map}
            select={(m) => {
              setSelected(m);
              pick("");
            }}
            sides={sides}
          />
          <a href={"#hub?tab=maps&map=" + encodeURIComponent(map)}>Open Tactical Map Room · {mapLabel(map)} ↗</a>
          <h2 id="map-intel">Map intel · {mapLabel(map)}</h2>
          <ScrollRow subject="map picks" className="arena-picks">
            {maps.map((m) => (
              <button
                key={m}
                aria-pressed={map === m}
                onClick={() => {
                  setSelected(m);
                  pick("");
                }}
              >
                <img src={mapPhoto(m)} alt="" loading="lazy" />
                {mapLabel(m)}
              </button>
            ))}
          </ScrollRow>
          {focus && (
            <div className="prep-study">
              {plant && bounds && (
                <svg
                  key={study?.id + "-" + study?.round}
                  className="study-plan"
                  viewBox="0 0 1024 1024"
                  width="96"
                  height="96"
                  role="img"
                  aria-label={"Recorded plant location in round " + study?.round}
                >
                  <image
                    href={
                      "/replay-maps/" +
                      (map === "de_nuke" && nukeFloor(plant) === "lower" ? "nuke-lower" : map.slice(3)) +
                      ".png"
                    }
                    width="1024"
                    height="1024"
                  />
                  <circle
                    cx={(plant[0] - bounds.posX) / bounds.scale}
                    cy={(bounds.posY - plant[1]) / bounds.scale}
                    r="55"
                    stroke="#081b22"
                    strokeWidth="18"
                    fill="#ffc460"
                  />
                </svg>
              )}
              {sides.map((s) => (
                <button
                  key={s.side}
                  className="surface-button"
                  aria-pressed={s === focus}
                  onClick={() => pick(s.side)}
                >
                  {s.side} · {asPercent(s.wins, s.rounds)} · {s.rounds} rounds
                </button>
              ))}
              <strong>
                {sides.length < 2
                  ? "One side recorded"
                  : sides[0].wins * sides[1].rounds === sides[1].wins * sides[0].rounds
                    ? "Even sides"
                    : "Lower win rate · " + sides[0].side}
              </strong>
              {study && (
                <a key={study.id + study.round} href={roundMomentLink(study.id, study.round, study.ms)}>
                  Study {study.side} · R{study.round} · {study.title} ↗
                </a>
              )}
            </div>
          )}

          <details className="more-section">
            <summary>{mapLabel(map)} · Change map or explore matchups</summary>
            <Draft games={history} maps={maps} map={map} pick={setSelected} />
          </details>
        </>
      )}
      {maps.length > 0 && (
        <div className="review-filters">
          <small>Small samples may overstate performance.</small>
        </div>
      )}
      {record && (
        <>
          <div className="review-library-card">
            <h2>{mapLabel(record.map)} · Recent record</h2>
            <dl className="review-metrics">
              <div>
                <dt>Match record</dt>
                <dd>
                  <strong>
                    {record.wins}–{record.losses}–{record.draws}
                  </strong>
                  <span>Wins · Losses · Draws</span>
                </dd>
              </div>
              <div>
                <dt>Match win rate</dt>
                <dd>
                  <strong>{asPercent(record.wins, record.played)}</strong>
                  <span>{record.played} recent matches</span>
                </dd>
              </div>
              <div>
                <dt>Round stats coverage</dt>
                <dd>
                  <strong>
                    {covered.length} of {recent.length}
                  </strong>
                  <span>Matches with recorded round results</span>
                </dd>
              </div>
            </dl>
            {status === "archive" && (
              <p className="nupix-muted" role="status">
                Showing the saved match archive. Live history is temporarily unavailable.
              </p>
            )}
          </div>
          <section className="review-library-card" aria-labelledby="map-conversion-title">
            <h2 id="map-conversion-title">Results by side</h2>
            <div className="review-map-sides">
              {(["T", "CT"] as const).map((side) => (
                <div key={side}>
                  <h3>{side} side</h3>
                  <dl>
                    {stats.map((stat) => {
                      const total = covered.reduce(
                        (sum, report) => ({
                          wins: sum.wins + report.bySide[side][stat].wins,
                          rounds: sum.rounds + report.bySide[side][stat].rounds,
                        }),
                        { wins: 0, rounds: 0 },
                      );
                      return (
                        <div key={stat}>
                          <dt>{stat === "overall" ? "Rounds won" : conversionNames[stat]}</dt>
                          <dd>
                            <strong>{asPercent(total.wins, total.rounds)}</strong>
                            <span>
                              {total.rounds ? `${total.wins}/${total.rounds} rounds` : "No recorded rounds"}
                            </span>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              ))}
            </div>
          </section>
          {examples.length > 0 && (
            <section className="review-library-card" aria-labelledby="map-rounds-title">
              <h2 id="map-rounds-title">Rounds to review</h2>
              <ol className="review-debrief__moments">
                {examples.map((moment) => (
                  <li key={`${moment.id}-${moment.round}`}>
                    <a href={roundMomentLink(moment.id, moment.round, moment.ms)}>
                      <span className="review-moment__meta" data-outcome={moment.won ? "win" : "loss"}>
                        Round {moment.round} · {moment.side} · {formatDate(moment.game.finishedAt)}
                      </span>
                      <strong>{moment.title}</strong>
                      <span>{moment.detail}</span>
                      <span className="review-moment__link">Watch moment →</span>
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section className="review-library-card" aria-labelledby="map-matches-title">
            <h2 id="map-matches-title">Recent matches on {mapLabel(record.map)}</h2>
            <ul className="review-map-matches">
              {recent.map(({ id, finishedAt, teamScore }) => (
                <li key={id}>
                  <time dateTime={finishedAt}>{formatDate(finishedAt)}</time>
                  <strong>{teamScore?.join("–")}</strong>
                  <a href={`#review-${id}`} aria-label={`Review match on ${formatDate(finishedAt)}`}>
                    Review match →
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {history && !record && <p>No maps have a recorded Nupix match score yet.</p>}
    </section>
  );
}
