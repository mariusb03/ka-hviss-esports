import { useRef, useState } from "react";
import { highlightLibrary, type PublishedHighlight } from "../replay/videos";
import { clipMatchesKind, highlightKinds, highlightTitle, isReverseClip, reverseKinds, type ClipKind } from "../replay/video-format";
import ShareHighlight from "./ShareHighlight";
import "./Highlights.css";

const playerOptions = [...new Set(highlightLibrary.map(clip => clip.player))].sort((a, b) => a.localeCompare(b));
const mapOptions = [...new Set(highlightLibrary.map(clip => clip.map))].sort();
const matchDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const matchTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const modes = { highlights: "Highlights", reverse: "Reverse highlights", all: "All clips" } as const;
type Mode = keyof typeof modes;
const libraryMatches = [...new Map(highlightLibrary.map(clip => [clip.matchId, clip])).values()];

function mapName(map: string) {
  return map.replace(/^(de|cs)_/, "").replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

function clipName(clip: PublishedHighlight) {
  return `${clip.player} · ${highlightTitle(clip)}`;
}

export default function Highlights({ sharedClip, initialMatch = "", initialMode = "highlights" }: {
  sharedClip?: PublishedHighlight | null; initialMatch?: string; initialMode?: Mode;
}) {
  const [player, setPlayer] = useState("");
  const [map, setMap] = useState("");
  const [match, setMatch] = useState(initialMatch);
  const [kind, setKind] = useState<ClipKind | "">("");
  const [mode, setMode] = useState<Mode>(sharedClip && isReverseClip(sharedClip) ? "reverse" : initialMode);
  const [selected, setSelected] = useState(sharedClip?.src ?? "");
  const panel = useRef<HTMLElement>(null);
  const matchOptions = sharedClip && !libraryMatches.some(clip => clip.matchId === sharedClip.matchId) && sharedClip.map && sharedClip.finishedAt
    ? [sharedClip, ...libraryMatches] : libraryMatches;
  const hasFilters = Boolean(player || map || match || kind);
  const kinds = mode === "reverse" ? reverseKinds : mode === "highlights" ? highlightKinds : { ...highlightKinds, ...reverseKinds };
  const library: PublishedHighlight[] = sharedClip && !highlightLibrary.some(clip => clip.src === sharedClip.src)
    ? [sharedClip, ...highlightLibrary] : highlightLibrary;
  const clips = library.filter(clip =>
    (mode === "all" || isReverseClip(clip) === (mode === "reverse")) &&
    (!player || clip.player === player) && (!map || clip.map === map) &&
    (!match || clip.matchId === match) && (!kind || clipMatchesKind(clip, kind)));
  const active = clips.find(clip => clip.src === selected) ?? clips[0];

  function clearFilters() {
    setPlayer("");
    setMap("");
    setMatch("");
    setKind("");
    setSelected("");
  }

  return <section className="highlights-page" aria-labelledby="highlights-title">
      <header className="highlights-header">
        <div>
          <h1 id="highlights-title">Highlights</h1>
          <p>{mode === "reverse" ? "Team flashes, team kills, and other replay-verified mishaps." : "First-person clips from Nupix matches."}</p>
        </div>
        <div className="highlight-modes view-tabs" role="group" aria-label="Clip collection">
          {(Object.keys(modes) as Mode[]).map(value => <button key={value} type="button" aria-pressed={value === mode}
            onClick={() => { if (value !== mode) { setMode(value); setKind(""); } }}>{modes[value]}</button>)}
        </div>
      </header>
      {(library.length > 0 || hasFilters) && <div className="highlight-filters" role="group" aria-label="Clip filters">
          <label className="highlight-filter-match">Match
            <select value={match} onChange={event => setMatch(event.target.value)}>
              <option value="">All matches</option>
              {matchOptions.map(clip => <option key={clip.matchId} value={clip.matchId}>
                {clip.map && mapName(clip.map)}{clip.score && ` ${clip.score}`}{clip.finishedAt && ` · ${matchTime.format(new Date(clip.finishedAt))}`}
              </option>)}
              {match && !matchOptions.some(clip => clip.matchId === match) && <option value={match}>Selected match</option>}
            </select>
          </label>
          <label>Type
            <select value={kind} onChange={event => setKind(event.target.value as ClipKind | "")}>
              <option value="">All types</option>
              {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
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
          <button type="button" className="surface-button" aria-label="Clear filters" onClick={clearFilters} disabled={!hasFilters}>Clear</button>
        </div>}
      {sharedClip === null && <p className="highlight-empty highlight-unavailable" role="status">That shared highlight is unavailable.</p>}

      {active ? <div className="highlight-layout">
        <article className="highlight-watch" ref={panel} tabIndex={-1} aria-labelledby="active-highlight">
          <video key={active.src} poster={active.posterSrc} controls playsInline preload="metadata" aria-labelledby="active-highlight">
            <source src={active.src} type="video/mp4" />
          </video>
          <div className="highlight-watch__info">
            <div>
              {isReverseClip(active) && <span className="reverse-clip-label">Reverse highlight</span>}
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
            <h2 id="highlight-queue-title">{hasFilters ? "Matching clips" : mode === "reverse" ? "Latest reverse highlights" : "Latest clips"}</h2>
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
        {hasFilters ? "No clips match those filters." : mode === "reverse" ? "No reverse highlights have been published yet."
          : "Team clips will appear here after the next highlight sync."}
      </p>}

      <section className="highlight-recorder" aria-labelledby="highlight-recorder-title">
        <div>
          <h2 id="highlight-recorder-title">Record highlights</h2>
          <p>Queue clips from your Windows recorder PC anytime. Rendering starts once CS2 is closed and Steam is open.</p>
        </div>
        <div className="highlight-watch__actions">
          <a className="surface-button" href="nupix-record://start">Record on this PC</a>
          <a className="surface-button" href="nupix-recorder-status://open">Recorder status</a>
        </div>
      </section>
  </section>;
}
