import { story } from "../data/career";
import { RecapButton } from "../features/arcade";
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef } from "react";
import ScrollRow from "./ScrollRow";
import { RoundChart, type StorySelection } from "../features/matches";
import Story from "./Story";
import { MvpFilm } from "./MvpFilm";
import { Momentum } from "./Competition";
import { Count } from "./Experience";
import {
  LightningIcon,
  ChartBarIcon,
  CrosshairIcon,
  FilmStripIcon,
  MapTrifoldIcon,
  TrophyIcon,
} from "@phosphor-icons/react";
import { mapPhoto, portrait } from "../data/stage";
import { reviewTabs as tabs, type MatchReviewTab } from "../routes";
import { useMatchReviewData } from "../features/matches/useMatchReviewData";
import { matchRounds } from "virtual:nupix-replay-competition";
import { aimComparison, impactComparison, reviewColumns, type ReviewRound } from "../data/match-review";
import { formatGameMode, formatLeetifyRating, formatMetric, mapLabel } from "../data/match-format";
import type { ScoreboardPlayer } from "../data/match-scoreboard";
import { rosterIds } from "../data/team-match";
import { players } from "../data/players";
import Highlights from "../features/highlights";

import MatchDebrief from "./MatchDebrief";
import MatchDuels from "./MatchDuels";
import MatchReviewPlayer from "./MatchReviewPlayer";
import MatchScoreboard from "./MatchScoreboard";
import MatchShareCode from "./MatchShareCode";
import RoundReview from "./RoundReview";
import "./MatchReview.css";

const PersonalDebrief = lazy(() => import("../features/matches/PersonalDebrief"));
const sectionIcons = {
  debrief: LightningIcon,
  overview: TrophyIcon,
  stats: ChartBarIcon,
  duels: CrosshairIcon,
  rounds: MapTrifoldIcon,
  highlights: FilmStripIcon,
};
const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});
const roster = new Map(players.map((player) => [player.steamId, player]));
const numberAvailable = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

function Standouts({ players, base }: { players: ScoreboardPlayer[]; base: string }) {
  const categories = [
    {
      label: "The Carry · Leetify rating",
      read: (player: ScoreboardPlayer) => player.leetify_rating,
      format: formatLeetifyRating,
    },
    { label: "Most damage per round", read: (player: ScoreboardPlayer) => player.dpr, format: formatMetric },
    {
      label: "Ice Cold · Clutches",
      read: (player: ScoreboardPlayer) => player.competition?.clutchWins || undefined,
      format: String,
    },
  ];
  categories.push(
    { label: "Human Aimbot · Headshot kills", read: (p) => p.total_hs_kills || undefined, format: String },
    { label: "Wingman · Assists", read: (p) => p.total_assists || undefined, format: String },
    { label: "Flash master · Flash assists", read: (p) => p.flash_assist || undefined, format: String },
  );
  const leaders = categories.flatMap(({ label, read, format }) => {
    const best = Math.max(...players.map(read).filter(numberAvailable));
    if (!Number.isFinite(best)) return [];
    return [{ label, value: format(best), leaders: players.filter((player) => read(player) === best) }];
  });
  if (!leaders.length) return null;
  return (
    <section className="match-review__standouts" aria-labelledby="standouts-title">
      <h2 id="standouts-title">Nupix standouts</h2>
      <div className="match-review__standout-grid">
        {leaders.map(({ label, value, leaders }) => {
          const member = leaders.length === 1 ? roster.get(leaders[0].steam64_id) : undefined;
          return (
            <article key={label} className="match-review__standout">
              <h3>{label}</h3>
              <strong>{value}</strong>
              <div className="match-review__standout-players">
                {member && <img {...portrait(member)} alt="" width="40" height="40" />}
                {leaders.map((player) => (
                  <a key={player.steam64_id} href={playerUrl(base, player)}>
                    {player.name}
                  </a>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function playerUrl(base: string, player: ScoreboardPlayer) {
  return `${base}/stats?player=${encodeURIComponent(player.steam64_id)}`;
}

function RoundsStrip({ rounds, base }: { rounds: ReviewRound[]; base: string }) {
  return (
    <section className="match-review__panel match-review__rounds" aria-labelledby="round-history-title">
      <header className="match-review__section-heading">
        <h2 id="round-history-title">Round history</h2>
        <a href={`${base}/rounds`}>
          Open 2D replay <span aria-hidden="true">→</span>
        </a>
      </header>
      <Momentum rounds={rounds} base={base} />
      <ol aria-label="Open a round in the 2D replay">
        {rounds.map((round, i) => {
          const isSwap = i > 0 && round.side && rounds[i - 1].side && round.side !== rounds[i - 1].side;
          const result = round.winner === "main" ? "W" : round.winner === "opponent" ? "L" : "—";
          const label = `Round ${round.number}${round.side ? ` · Nupix started the round on ${round.side}` : ""} · ${
            round.winner === "main"
              ? "Nupix side won"
              : round.winner === "opponent"
                ? "Opponent side won"
                : "Winner unavailable"
          }`;
          return (
            <li key={round.number} className={isSwap ? "match-review__side-swap" : undefined}>
              <a
                href={`${base}/rounds/${round.number}`}
                aria-label={label}
                title={label}
                data-result={round.winner}
              >
                <span>{round.number}</span>
                <strong>{result}</strong>
              </a>
            </li>
          );
        })}
      </ol>
      <p className="match-review__legend">W = Nupix side won · L = opponent side won · Divider = side switch</p>
    </section>
  );
}

export default function MatchReview({
  id,
  tab,
  round,
  reverse,
  player,
  startMs,
  breakdown,
  highlightRound,
  sharedNote,
}: {
  id: string;
  tab: MatchReviewTab;
  round?: number;
  reverse?: boolean;
  player?: string;
  startMs?: number;
  breakdown?: boolean;
  highlightRound?: number;
  sharedNote?: string;
}) {
  const {
    summary,
    demo,
    clips,
    summaryStatus,
    provisional,
    demoStatus,
    retrySummary,
    retryDemo,
    map,
    finishedAt,
    mode,
    oriented,
    detailTeams,
    mainPlayers,
    opponentPlayers,
    recovered,
    rounds,
    mainScore,
    opponentScore,
    outcome,
  } = useMatchReviewData(id);
  const radar = mapPhoto(map);
  const name = map ? mapLabel(map) : "Match review";
  const activeTab = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const item = activeTab.current,
      rail = item?.parentElement;
    if (!item || !rail) return;
    function reveal() {
      if (!item || !rail || rail.scrollWidth <= rail.clientWidth) return;
      const link = item.getBoundingClientRect(),
        box = rail.getBoundingClientRect();
      if (link.left < box.left + 2 || link.right > box.right - 2)
        rail.scrollLeft += link.left - box.left - (box.width - link.width) / 2;
    }
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(rail);
    resize.observe(item);
    return () => resize.disconnect();
  }, [tab, demoStatus, clips.length]);
  const returnToStory = useRef(false);
  function showStory() {
    const panel = document.getElementById("match-storyline");
    panel?.focus({ preventScroll: true });
    panel?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (tab !== "overview" || !returnToStory.current) return;
    const frame = requestAnimationFrame(() => {
      showStory();
      returnToStory.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const [storyRound, setStoryRound] = useState<StorySelection>();
  const [fullBoard, setFullBoard] = useState(false);
  const base = `#review-${id}`;
  const run = oriented && tab === "overview" && demoStatus !== "missing" ? story(rounds) : undefined;
  const lineupReady = mainPlayers.length > 0 || opponentPlayers.length > 0;
  const nupixPlayers = [...mainPlayers, ...opponentPlayers].filter((row) => rosterIds.has(row.steam64_id));

  const featured = nupixPlayers
    .filter((p) => numberAvailable(p.total_kills))
    .sort((a, b) => b.total_kills! - a.total_kills!)
    .slice(0, 2);
  return (
    <section data-tab={tab} data-outcome={outcome} className="match-review" aria-labelledby="match-review-title">
      <div className="match-review__breadcrumbs">
        <a className="back-link" href="#match-list">
          ← Recent matches
        </a>
        <a className="back-link" href={`https://leetify.com/app/match-details/${summary?.id ?? id}/overview`}>
          View on Leetify ↗
        </a>
      </div>
      <header className={`match-review__hero${tab === "overview" ? "" : " match-review__hero--compact"}`}>
        {radar && (
          <img style={{ viewTransitionName: "map-" + id }} className="match-review__radar" src={radar} alt="" />
        )}
        <div className="match-review__identity">
          <div className="match-review__meta">
            {outcome && <span className={`match-result match-result--${outcome.toLowerCase()}`}>{outcome}</span>}
            {mode && <span>{formatGameMode(mode)}</span>}
          </div>
          <h1 id="match-review-title">{name}</h1>
          {finishedAt && Number.isFinite(Date.parse(finishedAt)) && (
            <time dateTime={finishedAt}>{dateTime.format(new Date(finishedAt))}</time>
          )}
          {run && run.longest >= 2 && (
            <a className="run-link" href={base + "/rounds/" + run.end}>
              Best run · {run.longest} straight wins · R{run.end} ↗
            </a>
          )}
        </div>
        {!oriented && lineupReady && <p>Team result unknown. The lineup does not identify a clear Nupix side.</p>}
        {outcome && (
          <div className="match-review__score" aria-label={`Nupix side ${mainScore}, opponents ${opponentScore}`}>
            <span>
              <strong>
                <Count value={mainScore!} />
              </strong>
              <small>Nupix side</small>
            </span>
            <span className="match-review__score-dash" aria-hidden="true">
              –
            </span>
            <span>
              <strong>
                <Count value={opponentScore!} />
              </strong>
              <small>Opponents</small>
            </span>
          </div>
        )}
        {tab === "overview" && featured.length > 0 && (
          <div className="review-cast">
            {featured.map((p) => {
              const member = roster.get(p.steam64_id);
              return (
                member && (
                  <a key={member.steamId} href={playerUrl(base, p)}>
                    <img {...portrait(member)} alt="" />
                    <span>
                      {member.name} · {p.total_kills} K
                    </span>
                  </a>
                )
              );
            })}
          </div>
        )}
      </header>
      {provisional && (
        <div className="review-preview" role="status">
          {summaryStatus === "loading" ? (
            "Showing recent result while full stats load…"
          ) : (
            <>
              Showing the recent feed. Full match stats are temporarily unavailable.{" "}
              <button type="button" className="surface-button" onClick={retrySummary}>
                Retry match stats
              </button>
            </>
          )}
        </div>
      )}
      <ScrollRow as="nav" subject="review tabs" className="match-review__tabs" aria-label="Match review sections">
        {tabs
          .filter(({ path }) => path !== "duels" || demoStatus !== "missing" || tab === "duels")
          .map(({ path, label }) => {
            const Icon = sectionIcons[path];
            return (
              <a
                key={path}
                ref={tab === path ? activeTab : undefined}
                href={path === "overview" ? base : `${base}/${path}`}
                aria-current={tab === path ? "page" : undefined}
              >
                <Icon weight="bold" aria-hidden="true" /> {label}{" "}
                {path === "rounds" && demoStatus === "missing" && " · Pending"}
                {path === "highlights" && clips.length > 0 && <span>{clips.length}</span>}
              </a>
            );
          })}
      </ScrollRow>
      {tab === "debrief" && (
        <Suspense fallback={<p>Loading player debrief…</p>}>
          {nupixPlayers.length ? (
            <PersonalDebrief
              id={id}
              requested={player}
              rows={nupixPlayers}
              lineup={mainPlayers}
              rounds={rounds}
              replay={demo?.rounds}
              evidence={matchRounds[id]?.evidence ?? []}
              summary={summary}
              map={map ?? undefined}
              own={mainScore}
              other={opponentScore}
              oriented={oriented}
              loading={demoStatus === "loading"}
            />
          ) : (
            <div className="match-review__message" role="status">
              {summaryStatus === "loading" || demoStatus === "loading"
                ? "Loading match stats…"
                : "No Nupix player stats available for this match."}
              {summaryStatus === "error" && (
                <button className="surface-button" onClick={retrySummary}>
                  Retry match stats
                </button>
              )}
              {demoStatus === "error" && (
                <button className="surface-button" onClick={retryDemo}>
                  Retry demo
                </button>
              )}
            </div>
          )}
        </Suspense>
      )}
      {tab === "overview" && nupixPlayers.length > 0 && (
        <div className="arc-strip">
          <RecapButton
            rounds={rounds}
            id={id}
            map={map ?? undefined}
            rows={nupixPlayers}
            result={outcome ?? "Result pending"}
            score={outcome ? mainScore + "–" + opponentScore : "—"}
          />
          {oriented && rounds.length > 0 && (
            <button className="story-jump" onClick={showStory}>
              Storyline ↓
            </button>
          )}
          <a href="#hub?tab=arcade">Arcade ↗</a>
        </div>
      )}
      {tab === "overview" && (
        <div className="match-review__body">
          {!demo && mode?.startsWith("matchmaking") && (
            <MatchShareCode matchId={summary?.id ?? id} matchLabel={name} />
          )}
          {nupixPlayers.length === 0 && (
            <div className="match-review__message" role="status">
              <p>
                {summaryStatus === "loading" || demoStatus === "loading"
                  ? "Loading match stats…"
                  : summaryStatus === "error"
                    ? "Match stats couldn’t load right now."
                    : "Nupix player stats aren’t available in the current history."}
              </p>
              {summaryStatus === "error" && (
                <button type="button" className="surface-button" onClick={retrySummary}>
                  Retry match stats
                </button>
              )}
            </div>
          )}

          {nupixPlayers.length > 0 && (
            <section className="match-review__panel" aria-labelledby="match-scoreboards-title">
              <header className="match-review__section-heading">
                <h2 id="match-scoreboards-title">Nupix scoreboard</h2>
                <a href={`${base}/stats`}>
                  See match details <span aria-hidden="true">→</span>
                </a>
              </header>
              <button
                className="board-switch surface-button"
                aria-pressed={fullBoard}
                onClick={() => setFullBoard(!fullBoard)}
              >
                Full scoreboard
              </button>
              <div className="review-table">
                <MatchScoreboard
                  players={nupixPlayers}
                  columns={reviewColumns}
                  map={name}
                  label="Nupix scoreboard"
                  rosterIds={rosterIds}
                  playerLink={(row) => playerUrl(base, row)}
                />
              </div>
              <div className="phone-board">
                <div>
                  <span>Player</span>
                  <span>K / D / A</span>
                  <span>ADR</span>
                </div>
                {nupixPlayers.map((p) => (
                  <a key={p.steam64_id} href={playerUrl(base, p)}>
                    <span>{p.name}</span>
                    <span>
                      {p.total_kills ?? "—"} / {p.total_deaths ?? "—"} / {p.total_assists ?? "—"}
                    </span>
                    <span>{formatMetric(p.dpr, 1)}</span>
                  </a>
                ))}
              </div>
              <Story rows={nupixPlayers} rounds={rounds} id={id} />
              <p className="match-review__legend">
                {summary ? "Data provided by Leetify. " : ""}
                {nupixPlayers.some((row) => recovered.has(row.steam64_id))
                  ? "The CS2 demo fills in K/D/A for additional players. "
                  : ""}
                {demoStatus === "loading" ? "Loading demo stats…" : "— means the stat is unavailable."}
              </p>
            </section>
          )}
          {oriented && rounds.length > 0 && (
            <RoundChart
              key={"probability-" + id}
              onFollow={() => {
                returnToStory.current = true;
              }}
              selected={storyRound}
              select={setStoryRound}
              clips={clips}
              map={map ?? undefined}
              lineup={mainPlayers}
              replay={demo?.rounds}
              id={id}
              summary={summary}
              rounds={rounds}
              own={mainScore}
              other={opponentScore}
              evidence={matchRounds[id]?.evidence ?? []}
            />
          )}
          {nupixPlayers.length > 0 && <Standouts players={nupixPlayers} base={base} />}
          {(nupixPlayers.length > 0 || rounds.length > 0) && (
            <details className="more-section">
              <summary>Round history and standout plays</summary> <MvpFilm key={id} rows={nupixPlayers} />
              {oriented && rounds.length > 0 && matchRounds[id] && (
                <MatchDebrief id={id} results={rounds} evidence={matchRounds[id].evidence} />
              )}
              {rounds.length > 0 ? (
                <RoundsStrip rounds={rounds} base={base} />
              ) : demoStatus === "missing" ? (
                <p className="match-review__legend">
                  Round history and demo stats will appear after the CS2 replay syncs.
                </p>
              ) : null}
            </details>
          )}
          {nupixPlayers.length > 0 && (
            <details className="more-section">
              <summary>Compare aim and round impact</summary>
              <section className="match-review__panel" aria-labelledby="match-comparison-title">
                <header className="match-review__section-heading">
                  <h2 id="match-comparison-title">Compare Nupix players</h2>
                </header>
                <div className="match-review__comparisons">
                  {(
                    [
                      ["Aim", aimComparison],
                      ["Round impact", impactComparison],
                    ] as const
                  ).map(([label, columns]) => (
                    <section className="match-review__lineup" key={label}>
                      <h3>{label}</h3>
                      <MatchScoreboard
                        players={nupixPlayers}
                        map={name}
                        label={`Nupix ${label.toLowerCase()} comparison`}
                        columns={columns}
                        rosterIds={rosterIds}
                        playerLink={(row) => playerUrl(base, row)}
                      />
                    </section>
                  ))}
                </div>
                <p className="match-review__legend">
                  Opening duels and clutch wins require verified round data from the CS2 demo.
                </p>
              </section>
            </details>
          )}
          {demo && (
            <details className="display-tools">
              <summary>Demo options</summary>
              {mode?.startsWith("matchmaking") ? (
                <MatchShareCode matchId={summary?.id ?? id} matchLabel={name} />
              ) : (
                "Replay available"
              )}{" "}
              <a href="nupix-recorder-status://open">Recorder status</a>
            </details>
          )}
        </div>
      )}
      {tab === "stats" && (
        <div className="match-review__body">
          {!lineupReady && (summaryStatus === "loading" || demoStatus === "loading") ? (
            <div className="match-review__message" role="status">
              <p>Loading match details…</p>
            </div>
          ) : !lineupReady && summaryStatus === "error" ? (
            <div className="match-review__message">
              <p>Match details couldn’t load right now.</p>
              <button type="button" className="surface-button" onClick={retrySummary}>
                Retry match stats
              </button>
            </div>
          ) : (
            <MatchReviewPlayer
              rounds={demo?.rounds}
              matchId={id}
              key={id + ":" + player}
              teams={detailTeams}
              replayStats={demo?.matchStats}
              recovered={recovered}
              initialPlayer={player}
            />
          )}
        </div>
      )}
      {tab === "duels" && (
        <div className="match-review__body">
          {demo ? (
            <MatchDuels
              oriented={oriented}
              allies={mainPlayers.filter((p) => !rosterIds.has(p.steam64_id)).map((p) => p.name)}
              demo={demo}
              base={base}
              teammates={nupixPlayers.map((row) => row.name)}
            />
          ) : (
            <div className="match-review__message">
              <h2>Head to head</h2>
              <p role="status">
                {demoStatus === "loading" ? "Loading demo duels…" : "Head-to-head stats need the CS2 demo."}
              </p>
              {demoStatus !== "loading" && <a href={`${base}/rounds`}>Check the 2D replay</a>}
            </div>
          )}
        </div>
      )}
      {tab === "rounds" && (
        <section className="match-review__body match-review__replay" aria-label="2D replay">
          {demo ? (
            <RoundReview
              key={`${round}-${startMs}-${breakdown}`}
              breakdown={breakdown}
              review={demo}
              reportId={id}
              initialRound={round}
              startMs={startMs}
              roundResults={rounds}
              summary={summary}
              sharedNote={sharedNote}
            />
          ) : (
            <div className="match-review__message">
              <h2>{demoStatus === "missing" ? "Replay pending" : "2D replay"}</h2>
              <p role="status">
                {demoStatus === "error"
                  ? "The CS2 demo couldn’t load right now."
                  : demoStatus === "loading"
                    ? "Loading the CS2 demo…"
                    : "The 2D map, round economy, and duel log will appear once this demo syncs."}
              </p>
              {demoStatus === "error" && (
                <button type="button" className="surface-button" onClick={retryDemo}>
                  Retry replay
                </button>
              )}
              {demoStatus === "missing" && (
                <>
                  {mode?.startsWith("matchmaking") && (
                    <MatchShareCode matchId={summary?.id ?? id} matchLabel={name} />
                  )}
                  <a href={base}>Back to match stats</a>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {tab === "highlights" && (
        <Highlights
          key={`${reverse}-${highlightRound}-${player}`}
          initialPlayer={
            highlightRound
              ? clips.find((c) => c.round === highlightRound && c.player === player)?.player
              : undefined
          }
          matchId={id}
          finishedAt={finishedAt}
          rounds={rounds}
          initialRound={highlightRound}
          initialMode={reverse ? "reverse" : highlightRound ? "all" : undefined}
          embedded
        />
      )}
    </section>
  );
}
