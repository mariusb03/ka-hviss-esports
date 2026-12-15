import { Draft } from "./Career";
import { useState } from "react";
import { matchRounds } from "virtual:nupix-replay-competition";
import { formatDate, mapLabel } from "../data/match-format";
import { useResource } from "../data/use-resource";

import { loadTeamHistory } from "../data/team-history";
import { buildTeamMapRecord } from "../data/team-map-record";
import { useTeamLibrary } from "../data/use-team-library";
import { conversionKinds, conversionNames, roundInsights, roundMomentLink } from "../replay/round-insights";
import "./TeamReview.css";

const sample = 12;
const stats = ["overall", ...conversionKinds] as const;
const asPercent = (wins: number, rounds: number) => (rounds ? `${Math.round((wins * 100) / rounds)}%` : "—");

export default function MapPrep({ initialMap }: { initialMap?: string }) {
  const [selected, setSelected] = useState(initialMap ?? "");
  const plays = useTeamLibrary().filter((item) => item.kind === "play");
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
  const first = moments[0];
  const second =
    first &&
    (moments.find((moment) => moment.id !== first.id && moment.won !== first.won) ??
      moments.find((moment) => moment.id !== first.id) ??
      moments.find((moment) => moment.round !== first.round));
  const examples = [first, second].filter((moment) => moment !== undefined);
  const mapPlays = plays.filter((play) => play.point.map === map);

  return (
    <section className="review-library" aria-labelledby="map-prep-title">
      <a className="back-link" href="#match-list">
        ← Recent matches
      </a>
      <header className="review-library__heading">
        <h1 id="map-prep-title">Map prep</h1>
        <p>Check how Nupix has played each map before the next queue.</p>
      </header>
      {status === "loading" && <p role="status">Loading map records…</p>}
      {status === "error" && (
        <div className="review-library-card">
          <p role="alert">Map records couldn’t load.</p>
          <button className="surface-button" type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {map && history && <Draft games={history} maps={maps} map={map} pick={setSelected} />}
      {maps.length > 0 && (
        <div className="review-filters">
          <label>
            Map
            <select value={map} onChange={(event) => setSelected(event.target.value)}>
              {maps
                .toSorted((a, b) => mapLabel(a).localeCompare(mapLabel(b)))
                .map((value) => (
                  <option key={value} value={value}>
                    {mapLabel(value)}
                  </option>
                ))}
            </select>
          </label>
          {map && (
            <a className="surface-button" href={`#playbook?map=${map}`}>
              View saved plays{mapPlays.length > 0 ? ` (${mapPlays.length})` : ""}
            </a>
          )}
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
