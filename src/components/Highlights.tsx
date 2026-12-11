import { useRef, useState } from "react";
import { highlightLibrary, type PublishedHighlight } from "../replay/videos";
import { highlightTitle } from "../replay/video-format";
import ShareHighlight from "./ShareHighlight";
import "./Highlights.css";

const playerOptions = [...new Set(highlightLibrary.map(clip => clip.player))].sort((a, b) => a.localeCompare(b));
const mapOptions = [...new Set(highlightLibrary.map(clip => clip.map))].sort();
const matchDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function mapName(map: string) {
  return map.replace(/^(de|cs)_/, "").replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

function clipName(clip: PublishedHighlight) {
  return `${clip.player} · ${highlightTitle(clip)}`;
}

export default function Highlights({ sharedClip }: { sharedClip?: PublishedHighlight | null }) {
  const [player, setPlayer] = useState("");
  const [map, setMap] = useState("");
  const [selected, setSelected] = useState(sharedClip?.src ?? "");
  const panel = useRef<HTMLElement>(null);
  const clips: PublishedHighlight[] = highlightLibrary.filter(clip => (!player || clip.player === player) && (!map || clip.map === map));
  if (sharedClip && !player && !map && !clips.some(clip => clip.src === sharedClip.src)) clips.unshift(sharedClip);
  const active = clips.find(clip => clip.src === selected) ?? clips[0];

  function clearFilters() {
    setPlayer("");
    setMap("");
    setSelected("");
  }

  return <section className="highlights-page" aria-labelledby="highlights-title">
      <header className="highlights-header">
        <div>
          <h1 id="highlights-title">Highlights</h1>
          <p>First-person clips from Nupix matches.</p>
        </div>
        {highlightLibrary.length > 0 && <div className="highlight-filters" role="group" aria-label="Clip filters">
          <label>Player
            <select value={player} onChange={event => setPlayer(event.target.value)}>
              <option value="">All players</option>
              {playerOptions.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>Map
            <select value={map} onChange={event => setMap(event.target.value)}>
              <option value="">All maps</option>
              {mapOptions.map(code => <option key={code} value={code}>{mapName(code)}</option>)}
            </select>
          </label>
          <button type="button" className="surface-button" aria-label="Clear filters" onClick={clearFilters} disabled={!player && !map}>Clear</button>
        </div>}
      </header>
      {sharedClip === null && <p className="highlight-empty highlight-unavailable" role="status">That shared highlight is unavailable.</p>}

      {active ? <div className="highlight-layout">
        <article className="highlight-watch" ref={panel} tabIndex={-1} aria-labelledby="active-highlight">
          <video key={active.src} poster={active.posterSrc} controls playsInline preload="metadata" aria-labelledby="active-highlight">
            <source src={active.src} type="video/mp4" />
          </video>
          <div className="highlight-watch__info">
            <div>
              <h2 id="active-highlight">{clipName(active)}</h2>
              <p>{active.map && `${mapName(active.map)} · `}Round {active.round}
                {active.finishedAt && <> · <time dateTime={active.finishedAt}>{matchDate.format(new Date(active.finishedAt))}</time></>}</p>
              <p>{active.gameAudio ? "Game audio · Voice chat muted" : "Silent clip"}</p>
            </div>
            <div className="highlight-watch__actions">
              <a className="nupix-action" href={`#review-${active.matchId}`}>View match replay <span aria-hidden="true">→</span></a>
              <ShareHighlight key={active.src} clip={active} />
              <a className="highlight-download" href={active.src} download>Download MP4</a>
            </div>
          </div>
        </article>
        <section className="highlight-queue" aria-labelledby="highlight-queue-title">
          <header>
            <h2 id="highlight-queue-title">{player || map ? "Matching clips" : "Latest clips"}</h2>
            <span role="status">{clips.length} {clips.length === 1 ? "clip" : "clips"}</span>
          </header>
          <ol>
            {clips.map(clip => <li key={clip.src}>
              <button className="highlight-queue__clip" type="button" aria-pressed={active.src === clip.src} onClick={() => {
                setSelected(clip.src);
                if (panel.current && panel.current.getBoundingClientRect().top < 0) {
                  panel.current.scrollIntoView({ block: "start", behavior: "instant" });
                  panel.current.focus({ preventScroll: true });
                }
              }}>
                <span><strong>{clipName(clip)}</strong><span>{clip.map && `${mapName(clip.map)} · `}Round {clip.round}</span></span>
                {clip.finishedAt && <time dateTime={clip.finishedAt}>{matchDate.format(new Date(clip.finishedAt))}</time>}
              </button>
              <ShareHighlight clip={clip} />
            </li>)}
          </ol>
        </section>
      </div> : <p className="highlight-empty" role="status">
        {highlightLibrary.length ? "No clips match those filters." : "Team clips will appear here after the first highlight sync."}
      </p>}

      <section className="highlight-recorder" aria-labelledby="highlight-recorder-title">
        <div>
          <h2 id="highlight-recorder-title">Record highlights</h2>
          <p>On the Windows PC set up for Nupix, leave Steam open and close CS2 to check for new clips.</p>
        </div>
        <div className="highlight-watch__actions">
          <a className="surface-button" href="nupix-record://start">Record on this PC</a>
          <a className="surface-button" href="nupix-recorder-status://open">Recorder status</a>
        </div>
      </section>
  </section>;
}
