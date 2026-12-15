import { Club, History, Mixes } from "./ClipClub";
import { Tile } from "./ClipGallery";
import { useFavorites, favoriteKey } from "./useFavorites";
import { HeartIcon } from "@phosphor-icons/react";
import ClipPreview from "./ClipPreview";
import { restoreVolume, rememberVolume } from "../replay/volume";
import { compareHighlightQuality } from "../replay/highlight-quality";
import ClipLineup from "./ClipLineup";
import { mapPhoto } from "../data/stage";
import ClipReactions from "./ClipReactions";
import { useRef, useState, useEffect } from "react";
import { mapLabel } from "../data/match-format";
import { hasHighlightScan, highlightLibrary, replayVideos, type PublishedHighlight } from "../replay/videos";
import {
  canRecordHighlight,
  clipContextLabels,
  clipMatchesKind,
  highlightClipKey,
  highlightKinds,
  highlightTitle,
  isReverseClip,
  reverseKinds,
  type ClipKind,
} from "../replay/video-format";
import { filterClips } from "../replay/clip-filters";
import { roundClock } from "../replay/clock";
import ShareHighlight from "./ShareHighlight";
import SaveClip from "./SaveClip";
import { publishedReview } from "../replay/published";
import "./Highlights.css";
import "./ClipStage.css";

const dateFormat = { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" } as const;
const matchDate = new Intl.DateTimeFormat("en-GB", dateFormat);
const matchTime = new Intl.DateTimeFormat("en-GB", { ...dateFormat, hour: "2-digit", minute: "2-digit" });
const modes = { highlights: "Highlights", reverse: "Reverse highlights", all: "All clips" } as const;
type Mode = keyof typeof modes;

function clipName(clip: PublishedHighlight) {
  return `${clip.player} · ${highlightTitle(clip)}`;
}

const quickTypes: ClipKind[] = [
  "ace",
  "clutch",
  "one-tap",
  "ninja-defuse",
  "flash-setup",
  "failed-clutch",
  "whiff",
  "team-flash",
];

const lightBuffers = new WeakMap<HTMLVideoElement, HTMLCanvasElement>();
function lightStage({ currentTarget: video }: React.SyntheticEvent<HTMLVideoElement>) {
  if (
    document.documentElement.dataset.reduce === "true" ||
    !video.videoWidth ||
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    video.dataset.noLight
  )
    return;
  const canvas = lightBuffers.get(video) ?? document.createElement("canvas");
  lightBuffers.set(video, canvas);
  if (canvas.width !== 1) canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  try {
    ctx.drawImage(video, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    video.parentElement?.style.setProperty("--glow", "rgb(" + r + " " + g + " " + b + " / .58)");
  } catch {
    video.dataset.noLight = "true";
  }
}
function HighlightVideo({
  clip,
  advance,
  canAdvance,
  play,
}: {
  clip: PublishedHighlight;
  advance: () => void;
  canAdvance: boolean;
  play: boolean;
}) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    window.dispatchEvent(new Event("highlight-selected"));
  }, [clip.src]);
  useEffect(() => {
    if (!count) return;
    if (!canAdvance) {
      const cancel = setTimeout(() => setCount(0), 0);
      return () => clearTimeout(cancel);
    }
    const timer = setTimeout(() => {
      if (count === 1) {
        setCount(0);
        advance();
      } else setCount(count - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [count, canAdvance, advance]);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <div className="clip-stage" data-ace={clip.kind === "ace"}>
        <video
          onLoadedMetadata={(e) => {
            try {
              if (location.hash.includes("resume=1")) {
                const t = Number(localStorage.getItem("watch:" + clip.src));
                if (t > 0 && t < e.currentTarget.duration - 1) e.currentTarget.currentTime = t;
              }
            } catch {
              /* blocked */
            }
          }}
          onTimeUpdate={(e) => {
            lightStage(e);
            try {
              if (!e.currentTarget.paused)
                localStorage.setItem("watch:" + clip.src, String(Math.floor(e.currentTarget.currentTime)));
            } catch {
              /* blocked */
            }
          }}
          key={attempt}
          src={clip.src}
          poster={clip.posterSrc}
          autoPlay={play}
          ref={restoreVolume}
          onVolumeChange={(e) => rememberVolume(e.currentTarget)}
          onEnded={() => {
            if (canAdvance) setCount(3);
          }}
          controls
          onPlay={() => {
            setCount(0);
            setStarted(true);
            try {
              const list = JSON.parse(localStorage.getItem("nupix:watched") ?? "[]");
              localStorage.setItem(
                "nupix:watched",
                JSON.stringify([clip.src, ...list.filter((v: string) => v !== clip.src)].slice(0, 12)),
              );
              window.dispatchEvent(new Event("clip-play"));
            } catch {
              /* blocked */
            }
          }}
          playsInline
          preload="metadata"
          aria-labelledby="active-highlight"
          onError={() => setFailed(true)}
        />
        {count > 0 && canAdvance && (
          <button className="countdown" onClick={() => setCount(0)}>
            Next in {count} · Cancel
          </button>
        )}
        {!started && !failed && (
          <div className="clip-intro">
            <small>
              {clip.score && clip.score + " · "}Round {clip.round} · {highlightTitle(clip)}
            </small>
            <b>{clip.player}</b>
          </div>
        )}
      </div>
      {failed && (
        <div className="highlight-watch__error">
          <p role="status">This clip couldn’t load.</p>
          <button
            type="button"
            className="surface-button"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Retry video
          </button>
        </div>
      )}
    </>
  );
}

export default function Highlights({
  sharedClip,
  initialMatch = "",
  initialMode = "highlights",
  matchId,
  initialRound,
  finishedAt: matchFinishedAt,
  embedded,
  playlist,
}: {
  sharedClip?: PublishedHighlight | null;
  initialMatch?: string;
  initialMode?: Mode;
  matchId?: string;
  finishedAt?: string;
  embedded?: boolean;
  initialRound?: number;
  playlist?: PublishedHighlight[];
}) {
  const [mix, setMix] = useState<PublishedHighlight[]>();
  const [swipe, enable] = useState(false);
  const touch = useRef(0);
  const [player, setPlayer] = useState("");
  const [map, setMap] = useState("");
  const [match, setMatch] = useState(initialMatch);
  const [kind, setKind] = useState<ClipKind | "">("");
  const [round, setRound] = useState(initialRound);
  const [mode, setMode] = useState<Mode>(
    playlist ? "all" : sharedClip && isReverseClip(sharedClip) ? "reverse" : initialMode,
  );
  const [selected, setSelected] = useState(sharedClip?.src ?? "");
  const [order, setOrder] = useState<"latest" | "best">("latest");
  const [filtersOpen, toggleFilters] = useState(false);
  const [now] = useState(Date.now);
  const [cinema, setCinema] = useState(false);
  useEffect(() => {
    if (!cinema) return;
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCinema(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [cinema]);
  const [autoplay, setAutoplay] = useState(false);
  const [playSrc, setPlaySrc] = useState("");
  const panel = useRef<HTMLElement>(null);
  const { favorites, toggle, temporary } = useFavorites();
  const [onlyFavorites, showFavorites] = useState(false);
  const hasFilters = Boolean(onlyFavorites || player || map || match || kind || round);
  const kinds =
    mode === "reverse"
      ? reverseKinds
      : mode === "highlights"
        ? highlightKinds
        : { ...highlightKinds, ...reverseKinds };
  const base = playlist ?? mix ?? (matchId ? replayVideos(matchId) : highlightLibrary);
  const fullLibrary =
    !mix && sharedClip && !base.some((clip) => clip.src === sharedClip.src) ? [sharedClip, ...base] : base;
  const savedClips = fullLibrary.filter((c) => favorites.has(favoriteKey(c)));
  const library = onlyFavorites ? savedClips : fullLibrary;
  const {
    modeClips,
    matchOptions,
    mapOptions,
    roundOptions,
    playerOptions,
    byPlayer,
    clips,
    active,
    activeIndex,
  } = filterClips(library, { mode, order, match, map, round, kind, player, selected });
  function step(direction: number) {
    const next = clips[activeIndex + direction];
    if (next) {
      setSelected(next.src);
      setPlaySrc(next.src);
    }
  }
  const weekly =
    !embedded && !playlist && !hasFilters && mode === "highlights"
      ? clips
          .filter((c) => c.finishedAt && Date.parse(c.finishedAt) >= now - 604800000)
          .sort(compareHighlightQuality)[0]
      : undefined;
  const replayLink =
    active && publishedReview(active.matchId)
      ? `#review-${active.matchId}/rounds/${active.round}?at=${active.momentMs}`
      : undefined;
  const tags = active
    ? clipContextLabels(active).concat(active.weapons?.map((weapon) => weapon.replaceAll("_", " ")) ?? [])
    : [];
  const finishedAt = matchFinishedAt ?? base[0]?.finishedAt;
  const categoryName =
    mode === "reverse" ? "Latest reverse highlights" : order === "best" ? "Best plays" : "Up next";

  function changeScope(nextMap: string, nextMatch: string, available = modeClips, nextRound = round) {
    const selectedRound = nextMatch === match && nextRound ? nextRound : undefined;
    const scoped = available.filter(
      (clip) =>
        (!nextMap || clip.map === nextMap) &&
        (!nextMatch || clip.matchId === nextMatch) &&
        (!selectedRound || clip.round === selectedRound),
    );
    const nextPlayer = player && scoped.some((clip) => clip.player === player) ? player : "";
    setMap(nextMap);
    setMatch(nextMatch);
    setRound(selectedRound);
    setPlayer(nextPlayer);
    if (kind && !scoped.some((clip) => (!nextPlayer || clip.player === nextPlayer) && clipMatchesKind(clip, kind)))
      setKind("");
  }

  function clearFilters() {
    showFavorites(false);
    setPlayer("");
    setMap("");
    setMatch("");
    setKind("");
    setRound(undefined);
    setSelected("");
  }

  function changeMode(next: Mode) {
    if (next === mode) return;
    const nextCollection = library.filter(
      (clip) => next === "all" || isReverseClip(clip) === (next === "reverse"),
    );
    setMode(next);
    changeScope(map, match, nextCollection);
    if (next === "reverse") setOrder("latest");
  }

  return (
    <section
      data-reverse={mode === "reverse"}
      className={`highlights-page${embedded ? " highlights-page--embedded" : ""}`}
      aria-labelledby="highlights-title"
    >
      <header className="highlights-header">
        {!playlist && (
          <div>
            {embedded ? (
              <h2 id="highlights-title">Match highlights</h2>
            ) : (
              <>
                <h1 id="highlights-title">Highlights</h1>
                <nav className="clip-links" aria-label="Highlight tools">
                  <a href="#hub?tab=tv">Nupix TV</a>
                  <a href="#hub?tab=studio">Studio</a>
                  <a href="#favorites">♥ Favorites ({savedClips.length})</a>
                  <a href="#collections">Collections</a>
                </nav>
              </>
            )}
          </div>
        )}
        {playlist ? (
          <h3 id="highlights-title">Playlist</h3>
        ) : (
          <div className="highlight-modes view-tabs" role="group" aria-label="Clip collection">
            {embedded && (
              <button
                aria-pressed={onlyFavorites}
                onClick={() => {
                  clearFilters();
                  setMode("all");
                  showFavorites(!onlyFavorites);
                }}
              >
                ♥ Favorites ({savedClips.length})
              </button>
            )}
            {(Object.keys(modes) as Mode[]).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={!onlyFavorites && value === mode}
                onClick={() => {
                  showFavorites(false);
                  changeMode(value);
                }}
              >
                {modes[value]}
              </button>
            ))}
          </div>
        )}
      </header>
      {!playlist && (library.length > 0 || hasFilters) && (
        <button
          className="surface-button clip-filter-toggle"
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => toggleFilters(!filtersOpen)}
        >
          {filtersOpen ? "Hide filters" : hasFilters ? "Edit active filters" : "Filter clips"} · {clips.length}
        </button>
      )}
      {!playlist && !filtersOpen && hasFilters && (
        <button className="surface-button" onClick={clearFilters}>
          Clear ·{" "}
          {[
            onlyFavorites && "Favorites",
            player,
            map && mapLabel(map),
            match && "Match",
            kind && kinds[kind as keyof typeof kinds],
            round && "R" + round,
          ]
            .filter(Boolean)
            .join(" · ")}
        </button>
      )}
      {mix && (
        <button
          className="surface-button"
          onClick={() => {
            setMix(undefined);
            clearFilters();
          }}
        >
          Exit playlist ×
        </button>
      )}
      <div className="clip-filter-group" data-expanded={filtersOpen}>
        {!playlist && (library.length > 0 || hasFilters) && (
          <div className="highlight-filters" role="group" aria-label="Clip filters">
            {!matchId && (
              <label>
                <span id="highlight-filter-map">Map</span>
                <select
                  aria-labelledby="highlight-filter-map"
                  value={map}
                  onChange={(event) => {
                    const next = event.target.value;
                    changeScope(
                      next,
                      match && (!next || library.some((clip) => clip.matchId === match && clip.map === next))
                        ? match
                        : "",
                    );
                  }}
                >
                  <option value="">All maps</option>
                  {mapOptions.map((code) => (
                    <option key={code} value={code}>
                      {mapLabel(code)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!matchId && (
              <label className="highlight-filter-match">
                <span id="highlight-filter-match">Match</span>
                <select
                  aria-labelledby="highlight-filter-match"
                  value={match}
                  onChange={(event) => changeScope(map, event.target.value)}
                >
                  <option value="">All matches</option>
                  {matchOptions.map((clip) => (
                    <option key={clip.matchId} value={clip.matchId}>
                      {clip.map && mapLabel(clip.map)}
                      {clip.score && ` ${clip.score}`}
                      {clip.finishedAt && ` · ${matchTime.format(new Date(clip.finishedAt))}`}
                    </option>
                  ))}
                  {match && !matchOptions.some((clip) => clip.matchId === match) && (
                    <option value={match}>Selected match</option>
                  )}
                </select>
              </label>
            )}
            {(matchId || match) && (
              <label>
                Round
                <select
                  value={round ?? ""}
                  onChange={(event) => {
                    changeScope(map, match, modeClips, Number(event.target.value));
                  }}
                >
                  <option value="">All rounds</option>
                  {roundOptions.map((number) => (
                    <option key={number} value={number}>
                      Round {number}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span id="highlight-filter-player">Player</span>
              <select
                aria-labelledby="highlight-filter-player"
                value={player}
                onChange={(event) => setPlayer(event.target.value)}
              >
                <option value="">All players</option>
                {playerOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span id="highlight-filter-type">Type</span>
              <select
                aria-labelledby="highlight-filter-type"
                value={kind}
                onChange={(event) => setKind(event.target.value as ClipKind | "")}
              >
                <option value="">All types</option>
                {Object.entries(kinds).map(([key, label]) => {
                  const count = byPlayer.filter((clip) => clipMatchesKind(clip, key as ClipKind)).length;
                  return (
                    <option key={key} value={key} disabled={!count && kind !== key}>
                      {label} ({count})
                    </option>
                  );
                })}
              </select>
            </label>
            <label>
              <span id="highlight-filter-sort">Sort by</span>
              <select
                aria-labelledby="highlight-filter-sort"
                value={order}
                onChange={(event) => setOrder(event.target.value === "best" ? "best" : "latest")}
                disabled={mode === "reverse"}
              >
                <option value="latest">Newest</option>
                <option value="best">Best plays</option>
              </select>
            </label>
            <button
              type="button"
              className="surface-button"
              aria-label="Clear filters"
              onClick={clearFilters}
              disabled={!hasFilters}
            >
              Clear
            </button>
          </div>
        )}
        {!playlist && byPlayer.length > 0 && (
          <div className="highlight-quick-types view-tabs" role="group" aria-label="Quick highlight types">
            {quickTypes
              .filter((type) => Object.hasOwn(kinds, type) && byPlayer.some((clip) => clipMatchesKind(clip, type)))
              .map((type) => (
                <button
                  type="button"
                  key={type}
                  aria-pressed={kind === type}
                  onClick={() => setKind(kind === type ? "" : type)}
                >
                  {Object.hasOwn(highlightKinds, type)
                    ? highlightKinds[type as keyof typeof highlightKinds]
                    : reverseKinds[type as keyof typeof reverseKinds]}
                </button>
              ))}
          </div>
        )}
      </div>
      {sharedClip === null && (
        <p className="highlight-empty highlight-unavailable" role="status">
          That shared highlight is unavailable.
        </p>
      )}

      {active ? (
        <div className="highlight-layout" data-cinema={cinema}>
          <article
            className="highlight-watch"
            ref={panel}
            data-swipe={swipe}
            onTouchStart={(e) =>
              (touch.current =
                e.target instanceof Element && e.target.closest(".clip-stage") ? e.touches[0].clientY : NaN)
            }
            onTouchEnd={(e) => {
              const d = touch.current - e.changedTouches[0].clientY;
              if (swipe && Math.abs(d) > 65) step(Math.sign(d));
            }}
            onKeyDown={(e) => {
              if (
                e.target instanceof HTMLVideoElement ||
                e.target instanceof HTMLInputElement ||
                e.target instanceof HTMLSelectElement ||
                e.ctrlKey ||
                e.metaKey
              )
                return;
              if (e.key === "n" || e.key === "p") step(e.key === "n" ? 1 : -1);
            }}
            tabIndex={-1}
            aria-labelledby="active-highlight"
          >
            <button
              className="cinema-toggle"
              aria-pressed={cinema}
              onClick={() => {
                setCinema(!cinema);
                requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
              }}
            >
              {cinema ? "Exit cinema" : "Cinema mode"}
            </button>
            <button
              className="cinema-toggle"
              onClick={() => {
                const v = panel.current?.querySelector("video");
                if (v) {
                  v.pause();
                  window.dispatchEvent(
                    new CustomEvent("mini-player", {
                      detail: { src: v.currentSrc || v.src, time: v.currentTime },
                    }),
                  );
                }
              }}
            >
              Pop out
            </button>
            {clips.length > 1 && (
              <button className="cinema-toggle" aria-pressed={swipe} onClick={() => enable(!swipe)}>
                {swipe ? "Exit swipe" : "Swipe ↕"}
              </button>
            )}
            <HighlightVideo
              canAdvance={autoplay && activeIndex + 1 < clips.length}
              key={"video:" + active.src}
              clip={active}
              play={playSrc === active.src}
              advance={() => {
                const next = clips[activeIndex + 1];
                if (autoplay && next) {
                  setPlaySrc(next.src);
                  setSelected(next.src);
                }
              }}
            />
            <button
              className="favorite"
              aria-pressed={favorites.has(favoriteKey(active))}
              onClick={() => toggle(active)}
            >
              <HeartIcon weight={favorites.has(favoriteKey(active)) ? "fill" : "regular"} />{" "}
              {favorites.has(favoriteKey(active)) ? "Favorited" : "Favorite"} · this device
            </button>
            {temporary && <small role="status">Storage unavailable. Saved for this session only.</small>}
            <div className="highlight-watch__transport" role="group" aria-label="Navigate clips">
              <button
                className="surface-button"
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => step(-1)}
              >
                ← Previous clip
              </button>
              <span role="status">
                {activeIndex + 1} of {clips.length}
              </span>
              <button
                className="surface-button"
                type="button"
                disabled={activeIndex >= clips.length - 1}
                onClick={() => step(1)}
              >
                Next clip →
              </button>
            </div>
            {clips[activeIndex + 1] && (
              <small className="next-tease">
                Up next · {clips[activeIndex + 1].player} · {mapLabel(clips[activeIndex + 1].map ?? "")} · R
                {clips[activeIndex + 1].round}
              </small>
            )}
            <details className="clip-social">
              <summary>Similar clips, reactions & voting</summary>{" "}
              <Club key={"club:" + active.src} clip={active} />
              <small className="shortcut-note">N / P · next or previous with the clip panel focused</small>
              <ClipReactions key={"reaction:" + active.src} src={active.src} />
            </details>{" "}
            <div className="highlight-watch__info">
              <div>
                {isReverseClip(active) && <span className="reverse-clip-label">Reverse highlight</span>}
                <h2 id="active-highlight">{clipName(active)}</h2>
                <p>
                  {active.map && `${mapLabel(active.map)} · `}Round {active.round}
                  {active.finishedAt && (
                    <>
                      {" "}
                      · <time dateTime={active.finishedAt}>{matchDate.format(new Date(active.finishedAt))}</time>
                    </>
                  )}
                </p>
                <p>{active.gameAudio ? "Game audio · Voice chat muted" : "Silent clip"}</p>
                {tags.length > 0 && (
                  <ul className="highlight-context" aria-label="Clip details">
                    {tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="highlight-watch__actions">
                {replayLink && (
                  <a className="surface-button" href={replayLink}>
                    Watch moment in 2D <span aria-hidden="true">→</span>
                  </a>
                )}
                {!embedded && (
                  <a className="highlight-download" href={`#review-${active.matchId}`}>
                    Review match <span aria-hidden="true">→</span>
                  </a>
                )}
                <ShareHighlight key={active.src} clip={active} />
                <a className="highlight-download" href={active.src} download>
                  Download MP4
                </a>
                {!playlist && (
                  <SaveClip
                    key={`save-${active.src}`}
                    clip={{ matchId: active.matchId, key: highlightClipKey(active) }}
                  />
                )}
              </div>
            </div>
            {replayLink && active.sourceSegments && active.sourceSegments.length > 1 && (
              <div className="highlight-source-segments">
                <h3>Original round segments</h3>
                <ul>
                  {active.sourceSegments.map(({ startMs, endMs }) => (
                    <li key={startMs}>
                      <a href={`${replayLink.split("?")[0]}?at=${startMs}`}>
                        {roundClock(startMs)}–{roundClock(endMs)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
          <section className="highlight-queue" aria-labelledby="highlight-queue-title">
            <header>
              <label className="auto-next">
                <input
                  type="checkbox"
                  checked={autoplay}
                  onChange={(e) => {
                    setAutoplay(e.target.checked);
                    setPlaySrc("");
                  }}
                />{" "}
                Autoplay
              </label>
              <h2 id="highlight-queue-title">
                {playlist
                  ? "Collection order"
                  : hasFilters
                    ? "Matching clips"
                    : matchId && order === "latest"
                      ? "Match clips"
                      : categoryName}
              </h2>
              <span role="status">
                {clips.length} {clips.length === 1 ? "clip" : "clips"}
              </span>
            </header>
            <ol>
              {clips.map((clip) => (
                <li key={clip.src}>
                  <button
                    className="highlight-queue__clip"
                    type="button"
                    aria-pressed={active.src === clip.src}
                    onClick={() => {
                      setSelected(clip.src);
                      if (panel.current && panel.current.getBoundingClientRect().top < 0) {
                        panel.current.scrollIntoView({ block: "start", behavior: "instant" });
                        panel.current.focus({ preventScroll: true });
                      }
                    }}
                  >
                    <span>
                      <ClipPreview clip={clip} />
                      <strong>{clipName(clip)}</strong>
                      <span>
                        {clip.map && `${mapLabel(clip.map)} · `}Round {clip.round}
                      </span>
                    </span>
                    {clip.finishedAt && (
                      <time dateTime={clip.finishedAt}>{matchDate.format(new Date(clip.finishedAt))}</time>
                    )}
                  </button>
                  <ShareHighlight clip={clip} />
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <p className="highlight-empty" role="status">
          {onlyFavorites && !savedClips.length
            ? "Select Favorite on any clip to save it here."
            : hasFilters
              ? "No clips match those filters."
              : matchId && !base.length && hasHighlightScan(matchId)
                ? "This match was scanned. No clips qualified."
                : mode === "reverse"
                  ? "No reverse highlights have been published yet."
                  : "Team clips will appear here after the next highlight sync."}
        </p>
      )}

      {!playlist && !matchId && matchOptions.length > 1 && (
        <div className="clip-strip" role="group" aria-label="Browse clips by match">
          <button type="button" aria-pressed={!match} onClick={() => changeScope(map, "")}>
            All matches
          </button>
          {matchOptions.map((c) => (
            <button
              type="button"
              key={c.matchId}
              aria-pressed={match === c.matchId}
              onClick={() => changeScope(map, c.matchId)}
            >
              <img src={mapPhoto(c.map)} alt="" loading="lazy" />
              <span>
                {c.map && mapLabel(c.map)} {c.score}
                <small>{c.finishedAt && matchTime.format(new Date(c.finishedAt))}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      {!embedded && !playlist && (
        <>
          <History />
          <Mixes
            pick={(list) => {
              clearFilters();
              setMode("all");
              setMix(list);
              setPlaySrc(list[0].src);
              setSelected(list[0].src);
              setAutoplay(true);
              panel.current?.scrollIntoView({ block: "start" });
            }}
          />
        </>
      )}
      {weekly && (
        <button
          className="weekly"
          style={{
            backgroundImage: "linear-gradient(90deg,#031822fa,#03182255),url(" + mapPhoto(weekly.map) + ")",
          }}
          onClick={() => {
            setSelected(weekly.src);
            panel.current?.scrollIntoView({ block: "center" });
          }}
        >
          Clip of the week · {clipName(weekly)} · Round {weekly.round}
        </button>
      )}
      {active && !embedded && !playlist && !cinema && clips.length > 1 && (
        <section className="reel-row" aria-label="Featured clips">
          {clips.slice(0, 8).map((c) => (
            <button
              key={c.src}
              className="film-tile"
              aria-pressed={active.src === c.src}
              onClick={() => {
                setSelected(c.src);
                panel.current?.scrollIntoView({ block: "start" });
                panel.current?.focus({ preventScroll: true });
              }}
            >
              <Tile clip={c} />
            </button>
          ))}
        </section>
      )}
      {active && !embedded && <ClipLineup key={active.matchId} clip={active} />}
      {!playlist && (!matchId || canRecordHighlight(finishedAt)) && (
        <section className="highlight-recorder" aria-labelledby="highlight-recorder-title">
          <div>
            <h2 id="highlight-recorder-title">Record highlights</h2>
            <p>
              Queue clips from your Windows recorder PC anytime. Rendering starts once CS2 is closed and Steam is
              open.
            </p>
          </div>
          <div className="highlight-watch__actions">
            <a
              className="surface-button"
              href={matchId ? `nupix-record-match://${matchId}` : "nupix-record://start"}
            >
              {matchId ? "Record this match" : "Record on this PC"}
            </a>
            <a className="surface-button" href="nupix-recorder-status://open">
              Recorder status
            </a>
          </div>
        </section>
      )}
    </section>
  );
}
