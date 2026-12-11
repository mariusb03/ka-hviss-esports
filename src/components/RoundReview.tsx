import { useMemo, useState } from "react";
import { tradeWindowSeconds, type Review } from "../replay/review";
import RoundPlayback from "./RoundPlayback";
import RoundScoreboard from "./RoundScoreboard";
import { findHighlights, type Highlight } from "../replay/highlights";
import { replayVideos } from "../replay/videos";
import { highlightTitle, isReverseClip } from "../replay/video-format";
import ShareHighlight from "./ShareHighlight";

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function RoundReview({ review, reportId, showHighlights = false }: {
  review: Review; reportId?: string; showHighlights?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [selectedClip, setSelectedClip] = useState(0);
  const [view, setView] = useState<"map" | "economy" | "log" | "highlights">(showHighlights ? "highlights" : "map");
  const [cue, setCue] = useState<{ highlight: Highlight; sequence: number }>();
  const highlights = useMemo(() => findHighlights(review.rounds), [review.rounds]);
  const matchVideos = reportId ? replayVideos(reportId) : [];
  const videos = matchVideos.filter(clip => !isReverseClip(clip));
  const reverseCount = matchVideos.length - videos.length;
  const video = videos[selectedClip];
  const round = review.rounds[selected];
  if (!round) return null;
  const opening = round.duels[0];
  function selectRound(index: number) {
    setSelected(index);
    setCue(undefined);
  }
  return (<div className="replay-result">
        <header>
          <h3>{reportId ? "Match replay" : review.map.replace(/^(de|cs)_/, "")} <small>· {review.rounds.length} rounds</small></h3>
          <div className="round-select">
          <button type="button" aria-label="Previous round" disabled={selected === 0}
            onClick={() => selectRound(selected - 1)}>← Previous round</button>
          <label>Round <select value={selected} onChange={e => selectRound(Number(e.target.value))}>
            {review.rounds.map((item, index) => <option key={item.number} value={index}>{item.number}</option>)}
          </select></label>
          <button type="button" aria-label="Next round" disabled={selected === review.rounds.length - 1}
            onClick={() => selectRound(selected + 1)}>Next round →</button>
          </div>
        </header>
        <dl className="round-summary">
          <div><dt>Round winner</dt><dd>{round.economy?.winner ?? "Unavailable"}</dd></div>
          <div><dt>Opening kill</dt><dd>{opening ? `${opening.attacker.name} · ${clock(opening.seconds)}` : "None recorded"}</dd></div>
          <div><dt>Enemy kills</dt><dd>{round.duels.length}</dd></div>
          <div><dt>Trades</dt><dd>{round.duels.filter(duel => duel.delay !== undefined).length}</dd></div>
        </dl>
        <div className="view-tabs" role="group" aria-label="Round views">
          <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>2D map</button>
          <button type="button" aria-pressed={view === "economy"} onClick={() => { setCue(undefined); setView("economy"); }}>Scoreboard & economy</button>
          <button type="button" aria-pressed={view === "log"} onClick={() => { setCue(undefined); setView("log"); }}>Duel log</button>
          <button type="button" aria-pressed={view === "highlights"} onClick={() => setView("highlights")}
            aria-description={videos.length ? `${videos.length} first-person ${videos.length === 1 ? "clip" : "clips"}` : undefined}>
            Highlights{videos.length > 0 && <span className="pov-tab-count" aria-hidden="true">{videos.length}</span>}
          </button>
        </div>
        {view === "map" ? <RoundPlayback key={`${round.number}-${cue?.sequence ?? 0}`} map={review.map} round={round}
          reportId={reportId} version={review.motionVersion} highlight={cue?.highlight} />
        : view === "economy" ? <RoundScoreboard economy={round.economy} /> :
        view === "highlights" ? <section className="replay-highlights" aria-label="Match highlights">
          {reverseCount > 0 && <a className="back-link" href={`#highlights?match=${reportId}&view=reverse`}>
            Watch reverse highlights ({reverseCount})
          </a>}
          {video ? <div className="pov-highlight">
            <h4>First-person highlights</h4>
            {videos.length > 1 && <ol className="pov-clip-list" aria-label="Choose a first-person clip">
              {videos.map((clip, index) => <li key={clip.src}>
                <button type="button" aria-pressed={selectedClip === index} onClick={() => setSelectedClip(index)}>
                  <strong>{clip.player} · {highlightTitle(clip)}</strong>
                  <span>Round {clip.round} · {clock(clip.momentMs / 1000)}</span>
                </button>
                <ShareHighlight clip={clip} />
              </li>)}
            </ol>}
            <div className="pov-highlight-heading">
              <div>
                <p><strong id="pov-description">{video.player} · {highlightTitle(video)}
                  {` · Round ${video.round} · ${clock(video.momentMs / 1000)}`}</strong></p>
                <p className="pov-audio-note">{video.gameAudio ? "Game audio · Voice chat muted" : "Silent clip"}</p>
              </div>
              <div className="pov-highlight-actions">
                <ShareHighlight key={video.src} clip={video} />
                <a href={video.src} download>Download MP4</a>
              </div>
            </div>
            <video key={video.src} poster={video.posterSrc} controls playsInline preload="metadata" aria-labelledby="pov-description">
              <source src={video.src} type="video/mp4" />
            </video>
          </div> : reportId && <p>A first-person clip isn’t available for this match yet.</p>}
          <section aria-label="2D highlights">
          <h4>2D highlights</h4>
          <p>Jump into quick multikills and opening picks on the 2D map.</p>
          {highlights.length ? <ul>{highlights.map(item => <li key={`${item.round}-${item.name}-${item.momentMs}`}>
            <button type="button" onClick={() => {
              setSelected(review.rounds.findIndex(round => round.number === item.round));
              setCue(current => ({ highlight: item, sequence: (current?.sequence ?? 0) + 1 }));
              setView("map");
            }}>
              <span>Round {item.round} · {clock(item.momentMs / 1000)}</span>
              <strong>{item.name} · {item.kills > 1 ? `${item.kills}K` : "Opening kill"}</strong>
              <span>{item.side}{item.weapons.length ? ` · ${item.weapons.join(", ")}` : ""}</span>
            </button>
          </li>)}</ul> : <p>No recorded kills to highlight.</p>}
          </section>
        </section> :
        <section className="duel-log" aria-label="Round duel log">
        <p>Time starts when freeze time ends. A trade means a teammate killed the opponent within {tradeWindowSeconds} seconds of the death.</p>
        {round.duels.length ? <ol className="replay-timeline">
          {round.duels.map((duel, index) => <li key={index}>
            <time>{clock(duel.seconds)}</time>
            <div>
              {index === 0 && <strong className="replay-opening">Opening duel</strong>}
              <div><b>{duel.attacker.name}</b> ({duel.attacker.side}) killed <b>{duel.victim.name}</b> ({duel.victim.side})</div>
              {duel.delay !== undefined && <span className="replay-trade">Traded {duel.tradedVictim}’s death after {duel.delay.toFixed(2)} s</span>}
            </div>
            <small>{duel.weapon}</small>
          </li>)}
        </ol> : <p>No opposing-player kills recorded in this round.</p>}
        </section>}
      </div>
  );
}
