import { isFlag, usePreference } from "./usePreference";
import { forecast, roundContext } from "../features/matches";
import type { TeamMatch } from "../data/team-match";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import { useEffect, useMemo, useRef, useState } from "react";
import { tradeWindowSeconds, type Review } from "../replay/review";
import RoundPlayback from "../features/replay";
import RoundScoreboard from "./RoundScoreboard";
import { findHighlights, type Highlight } from "../replay/highlights";
import { highlightClipKey } from "../replay/video-format";
import { replayVideos } from "../replay/videos";
import { replayKey } from "../replay/replay-key";
import type { ReviewRound } from "../data/match-review";
import { decodeLibraryItem } from "../data/team-library";
import { useTeamLibrary } from "../data/use-team-library";
import { ReplayEntryCard } from "./ReplayEntry";

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function RoundReview({
  review,
  reportId,
  initialRound,
  startMs,
  roundResults,
  summary,
  sharedNote,
}: {
  review: Review;
  reportId?: string;
  initialRound?: number;
  startMs?: number;
  summary?: TeamMatch;
  roundResults?: ReviewRound[];
  sharedNote?: string;
}) {
  const [selected, setSelected] = useState(() =>
    Math.max(
      0,
      review.rounds.findIndex((round) => round.number === initialRound),
    ),
  );
  const { data: history } = useResource(summary ? loadTeamHistory : undefined);
  const odds = useMemo(() => {
    if (!roundResults) return;
    const opening =
      summary && history && !history.incomplete ? forecast(history.matches, summary)?.win : undefined;
    return roundContext(roundResults, review.rounds[selected]?.number, opening);
  }, [history, summary, roundResults, review, selected]);
  const [view, setView] = useState<"map" | "economy" | "log" | "highlights">("map");
  const [hidden, hide] = usePreference("nupix:hide-round-results", false, isFlag);
  const blind = hidden && view === "map";
  const [cue, setCue] = useState<{ highlight: Highlight; sequence: number }>();
  const [seekOnOpen, setSeekOnOpen] = useState(startMs);
  const [seekRevision, setSeekRevision] = useState(0);
  const [followedName, setFollowedName] = useState<string>();
  const [chain, setChain] = useState(false);
  const [director, direct] = useState(false);
  const [autoStart, start] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [focus, focusMode] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);
  const roundRail = useRef<HTMLOListElement>(null);
  const saved = useTeamLibrary();
  useEffect(() => {
    const track = () => setFullscreen(document.fullscreenElement === workspace.current);
    document.addEventListener("fullscreenchange", track);
    return () => document.removeEventListener("fullscreenchange", track);
  }, []);
  useEffect(() => {
    const rail = roundRail.current;
    const active = rail?.querySelector("[aria-current='step']");
    if (!rail || !active) return;
    const showSelected = () => {
      const track = rail.getBoundingClientRect();
      const marker = active.getBoundingClientRect();
      if (marker.left < track.left || marker.right > track.right) {
        rail.scrollLeft += marker.left - track.left - (track.width - marker.width) / 2;
      }
    };
    showSelected();
    const observer = new ResizeObserver(showSelected);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [selected]);
  const highlights = useMemo(() => findHighlights(review.rounds), [review.rounds]);
  const clips = useMemo(() => (reportId ? replayVideos(reportId) : []), [reportId]);
  const filmed = useMemo(() => new Set(clips.map((c) => c.round)), [clips]);
  const round = review.rounds[selected];
  if (!round) return null;
  const incoming = decodeLibraryItem(sharedNote);
  const shared =
    incoming?.kind === "note" && incoming.point.matchId === reportId && incoming.point.round === round.number
      ? incoming
      : undefined;
  const notes = saved
    .filter((item) => item.kind === "note")
    .filter(
      (item) =>
        item.point.matchId === reportId &&
        item.point.round === round.number &&
        (!shared || item.id !== shared.id || item.text !== shared.text || item.point.ms !== shared.point.ms),
    )
    .sort((a, b) => a.point.ms - b.point.ms);
  const pov = clips.find((c) => c.round === round.number);
  const roundClipCount = clips.filter((clip) => clip.round === round.number).length;
  const opening = round.duels[0];
  function selectRound(index: number, auto = false) {
    if (index < 0 || index >= review.rounds.length || index === selected) return;
    start(auto);
    setSelected(index);
    setCue(undefined);
    setSeekOnOpen(undefined);
  }
  function seek(ms: number) {
    setCue(undefined);
    setSeekOnOpen(ms);
    setSeekRevision((value) => value + 1);
    setView("map");
  }
  async function toggleFullscreen() {
    setFullscreenError(false);
    try {
      if (document.fullscreenElement === workspace.current) await document.exitFullscreen();
      else await workspace.current?.requestFullscreen();
    } catch {
      setFullscreenError(true);
    }
  }
  return (
    <div
      className="replay-result"
      data-blind={blind}
      data-focus={focus && view === "map"}
      ref={workspace}
      tabIndex={0}
      role="region"
      aria-label="Replay workspace"
      onKeyDown={(event) => {
        const key = replayKey(event);
        if (key === "j" || key === "k") {
          event.preventDefault();
          selectRound(selected + (key === "j" ? -1 : 1));
        }
        if (key === "f" && document.fullscreenEnabled) {
          event.preventDefault();
          void toggleFullscreen();
        }
      }}
    >
      <header>
        {reportId ? (
          <h2>
            Match replay <small>· {review.rounds.length} rounds</small>
          </h2>
        ) : (
          <h3>
            {review.map.replace(/^(de|cs)_/, "")} <small>· {review.rounds.length} rounds</small>
          </h3>
        )}
        <div className="replay-workspace__tools">
          {view === "map" && (
            <button className="surface-button" aria-pressed={focus} onClick={() => focusMode(!focus)}>
              {focus ? "Exit focus" : "Focus"}
            </button>
          )}
          <span>
            Round {round.number}
            {!blind && round.economy?.winner && ` · ${round.economy.winner} won`}
          </span>
          {view === "map" && (
            <button type="button" className="surface-button" aria-pressed={hidden} onClick={() => hide(!hidden)}>
              {hidden ? "Reveal round results" : "Hide round results"}
            </button>
          )}
          {document.fullscreenEnabled && (
            <button type="button" onClick={toggleFullscreen} className="surface-button">
              {fullscreen ? "Exit fullscreen" : "Fullscreen"}
            </button>
          )}
        </div>
      </header>
      {fullscreenError && <p role="status">Fullscreen is unavailable for this browser window.</p>}
      <div className="replay-round-rail">
        <button
          className="surface-button"
          type="button"
          aria-label="Previous round"
          disabled={selected === 0}
          onClick={() => selectRound(selected - 1)}
        >
          ←
        </button>
        <ol aria-label="Rounds" ref={roundRail}>
          {review.rounds.map((item, index) => {
            const result = roundResults?.find((row) => row.number === item.number);
            const hasClip = !blind && filmed.has(item.number);
            const won = result?.winner === "main";
            const status = blind ? undefined : result?.winner ? (won ? "W" : "L") : item.economy?.winner;
            const label =
              status === "W"
                ? "Nupix won"
                : status === "L"
                  ? "opponents won"
                  : status
                    ? `${status} won`
                    : "winner unavailable";
            return (
              <li
                key={item.number}
                data-swap={
                  index > 0 &&
                  Boolean(
                    result?.side &&
                    roundResults?.[index - 1]?.side &&
                    result.side !== roundResults[index - 1].side,
                  )
                }
              >
                <button
                  className="replay-round-rail__round"
                  type="button"
                  aria-current={index === selected ? "step" : undefined}
                  data-clip={hasClip || undefined}
                  data-result={blind ? undefined : result?.winner}
                  aria-label={blind ? `Round ${item.number}` : `Round ${item.number}, ${label}`}
                  title={blind ? undefined : label + (hasClip ? " · Video available" : "")}
                  onClick={() => selectRound(index)}
                >
                  <strong>{item.number}</strong>
                  {status && <small>{status}</small>}
                </button>
              </li>
            );
          })}
        </ol>
        <button
          className="surface-button"
          type="button"
          aria-label="Next round"
          disabled={selected === review.rounds.length - 1}
          onClick={() => selectRound(selected + 1)}
        >
          →
        </button>
      </div>
      <div className="replay-switch">
        <label>
          View{" "}
          <select
            aria-label="Round view"
            value={view}
            onChange={(e) => {
              const next = e.currentTarget.value;
              if (next === "map" || next === "economy" || next === "log" || next === "highlights") {
                if (next === "economy" || next === "log") setCue(undefined);
                setView(next);
              }
            }}
          >
            <option value="map">2D map</option>
            <option value="economy">Scoreboard &amp; economy</option>
            <option value="log">Duel log</option>
            <option value="highlights">2D highlights</option>
          </select>
        </label>
        {!blind && reportId && (
          <a href={`#review-${reportId}/highlights${roundClipCount ? `?round=${round.number}` : ""}`}>
            {roundClipCount
              ? `Round clips (${roundClipCount})`
              : clips.length
                ? `Video highlights (${clips.length})`
                : "Video highlights"}
          </a>
        )}
      </div>
      {sharedNote && !incoming && <p role="alert">This shared replay note link is incomplete or invalid.</p>}
      {!blind && shared && (
        <section className="review-library__shared" aria-label="Shared replay note">
          <h3>Shared replay note</h3>
          <ReplayEntryCard item={shared} shared jump={seek} />
        </section>
      )}
      {view === "map" ? (
        <RoundPlayback
          tools={{
            pov:
              pov && reportId
                ? {
                    src: pov.posterSrc,
                    label: pov.player || pov.name,
                    href: "#highlights/" + reportId + "/" + highlightClipKey(pov) + "?match=" + reportId,
                  }
                : undefined,
            blind,
            odds,
            chain,
            setChain,
            director,
            direct,
            autoStart,
            advance: selected + 1 < review.rounds.length ? () => selectRound(selected + 1, true) : undefined,
            rounds: review.rounds,
            version: review.motionVersion,
          }}
          key={`${round.number}-${cue?.sequence ?? 0}-${seekRevision}`}
          map={review.map}
          round={round}
          reportId={reportId}
          version={review.motionVersion}
          highlight={cue?.highlight}
          startMs={seekOnOpen}
          followedName={followedName}
          onFollowChange={setFollowedName}
        />
      ) : view === "economy" ? (
        <RoundScoreboard economy={round.economy} />
      ) : view === "highlights" ? (
        <section className="replay-highlights" aria-label="2D highlights">
          <h4>2D highlights</h4>
          <p>Jump into quick multikills and opening picks on the 2D map.</p>
          {highlights.length ? (
            <ul>
              {highlights.map((item) => (
                <li data-multi={item.kills > 1} key={`${item.round}-${item.name}-${item.momentMs}`}>
                  <button
                    type="button"
                    onClick={() => {
                      selectRound(review.rounds.findIndex((round) => round.number === item.round));
                      setCue((current) => ({ highlight: item, sequence: (current?.sequence ?? 0) + 1 }));
                      setView("map");
                    }}
                  >
                    <span>
                      Round {item.round} · {clock(item.momentMs / 1000)}
                    </span>
                    <strong>
                      {item.name} · {item.kills > 1 ? `${item.kills}K` : "Opening kill"}
                    </strong>
                    <span>
                      {item.side}
                      {item.weapons.length ? ` · ${item.weapons.join(", ")}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No recorded kills to highlight.</p>
          )}
        </section>
      ) : (
        <section className="duel-log" aria-label="Round duel log">
          <p>
            Time starts when freeze time ends. A trade means a teammate killed the opponent within{" "}
            {tradeWindowSeconds} seconds of the death.
          </p>
          {round.duels.length ? (
            <ol className="replay-timeline">
              {round.duels.map((duel, index) => (
                <li key={index}>
                  <button
                    className="duel-seek"
                    type="button"
                    aria-label={"Watch duel at " + clock(duel.seconds)}
                    onClick={() => seek(Math.max(0, Math.ceil(duel.seconds * 1000) - 2500))}
                  >
                    <time>{clock(duel.seconds)}</time> ▶
                  </button>
                  <div>
                    {index === 0 && <strong className="replay-opening">Opening duel</strong>}
                    <div>
                      <b>{duel.attacker.name}</b> ({duel.attacker.side}) killed <b>{duel.victim.name}</b> (
                      {duel.victim.side})
                    </div>
                    {duel.delay !== undefined && (
                      <span className="replay-trade">
                        Traded {duel.tradedVictim}’s death after {duel.delay.toFixed(2)} s
                      </span>
                    )}
                  </div>
                  <small>{duel.weapon}</small>
                </li>
              ))}
            </ol>
          ) : (
            <p>No opposing-player kills recorded in this round.</p>
          )}
        </section>
      )}
      {!blind && (
        <dl className="round-summary">
          <div>
            <dt>Round winner</dt>
            <dd>{round.economy?.winner ?? "Unavailable"}</dd>
          </div>
          <div>
            <dt>Opening kill</dt>
            <dd>{opening ? `${opening.attacker.name} · ${clock(opening.seconds)}` : "None recorded"}</dd>
          </div>
          <div>
            <dt>Enemy kills</dt>
            <dd>{round.duels.length}</dd>
          </div>
          <div>
            <dt>Trades</dt>
            <dd>{round.duels.filter((duel) => duel.delay !== undefined).length}</dd>
          </div>
        </dl>
      )}
      {!blind && notes.length > 0 && (
        <section className="review-library__items" aria-label="Notes for this round">
          <h3>Round notes</h3>
          {notes.map((item) => (
            <ReplayEntryCard key={item.id} item={item} jump={seek} />
          ))}
        </section>
      )}
      <details className="replay-hotkeys">
        <summary>Keyboard shortcuts</summary>
        <p>
          Focus the 2D map playback and press <kbd>Space</kbd> to play or pause, <kbd>←</kbd> or <kbd>→</kbd> to
          step one second, and <kbd>L</kbd> to switch floors on Nuke. In the replay workspace, <kbd>J</kbd> and{" "}
          <kbd>K</kbd> change rounds, and <kbd>F</kbd> toggles fullscreen when available.
        </p>
      </details>
    </div>
  );
}
