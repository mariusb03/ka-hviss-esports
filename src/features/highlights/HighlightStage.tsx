import { mapPhoto, portrait } from "../../data/stage";
import { useState, useRef, type RefObject } from "react";
import {
  ArrowCounterClockwiseIcon,
  CaretLeftIcon,
  CaretRightIcon,
  HeartIcon,
  MapTrifoldIcon,
  PictureInPictureIcon,
  MonitorPlayIcon,
  CornersOutIcon,
} from "@phosphor-icons/react";
import { Club } from "../../components/ClipClub";
import ClipReactions from "../../components/ClipReactions";
import ShareHighlight from "../../components/ShareHighlight";
import SaveClip from "../../components/SaveClip";
import { scoreLabel } from "../../replay/verified-scores";
import { players } from "../../data/players";
import { mapLabel } from "../../data/match-format";
import { publishedReview } from "../../replay/published";
import { highlightTitle, clipContextLabels, highlightClipKey, isReverseClip } from "../../replay/video-format";
import { roundClock } from "../../replay/clock";
import type { PublishedHighlight } from "../../replay/videos";
import { clipName, matchDate } from "./clip-display";
import HighlightVideo from "./HighlightVideo";

export default function HighlightStage({
  active,
  related,
  run,
  next,
  previous,
  activeIndex,
  clipCount,
  panel,
  cinema,
  setCinema,
  swipe,
  setSwipe,
  autoplay,
  playSrc,
  play,
  isFavorite,
  toggle,
  temporary,
  embedded,
  playlist,
}: {
  active: PublishedHighlight;
  related: PublishedHighlight[];
  run: (others: PublishedHighlight[]) => void;
  next?: PublishedHighlight;
  previous?: PublishedHighlight;
  activeIndex: number;
  clipCount: number;
  panel: RefObject<HTMLElement | null>;
  cinema: boolean;
  setCinema: (enabled: boolean) => void;
  swipe: boolean;
  setSwipe: (enabled: boolean) => void;
  autoplay: boolean;
  playSrc: string;
  play: (clip: PublishedHighlight) => void;
  isFavorite: (clip: PublishedHighlight) => boolean;
  toggle: (clip: PublishedHighlight) => void;
  temporary: boolean;
  embedded?: boolean;
  playlist: boolean;
}) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [denied, reportDenied] = useState("");
  async function fullscreen() {
    const video = panel.current?.querySelector("video");
    if (!video) return;
    try {
      if (document.fullscreenEnabled) await video.requestFullscreen();
      else if ("webkitEnterFullscreen" in video && typeof video.webkitEnterFullscreen === "function")
        video.webkitEnterFullscreen();
      else throw new Error("Fullscreen unsupported");
      reportDenied("");
    } catch {
      reportDenied(active.src);
    }
  }
  const [slowClip, markSlow] = useState("");
  const slow = slowClip === active.src;
  function replay() {
    const node = panel.current?.querySelector("video");
    if (!node || node.error) return;
    if (node.playbackRate === 0.5) {
      node.playbackRate = 1;
      return;
    }
    node.currentTime = 0;
    node.playbackRate = 0.5;
    void node.play().catch(() => {
      node.playbackRate = 1;
    });
  }
  function step(direction: number) {
    const clip = direction < 0 ? previous : next;
    if (clip) play(clip);
  }
  const replayLink = publishedReview(active.matchId)
    ? `#review-${active.matchId}/rounds/${active.round}?at=${active.momentMs}`
    : undefined;
  const tags = clipContextLabels(active).concat(
    active.weapons?.map((weapon) => weapon.replaceAll("_", " ")) ?? [],
  );
  const avatar = players.find((p) => p.name === active.player);
  return (
    <article
      className="highlight-watch"
      ref={panel}
      data-swipe={swipe}
      onTouchStart={(e) => {
        const point = e.touches[0];
        touch.current =
          swipe &&
          e.touches.length === 1 &&
          e.target instanceof Element &&
          e.target.closest(".clip-stage") &&
          !e.target.closest("button")
            ? { x: point.clientX, y: point.clientY }
            : null;
      }}
      onTouchCancel={() => {
        touch.current = null;
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!swipe || !start) return;
        const point = e.changedTouches[0];
        const dy = start.y - point.clientY;
        if (Math.abs(dy) > 65 && Math.abs(dy) > Math.abs(start.x - point.clientX) * 1.5) step(Math.sign(dy));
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
      <div className="clip-commands">
        <ShareHighlight key={active.src} clip={active} />
        <button
          className="favorite"
          aria-label={(isFavorite(active) ? "Favorited" : "Favorite") + " · this device"}
          aria-pressed={isFavorite(active)}
          onClick={() => toggle(active)}
        >
          <HeartIcon weight={isFavorite(active) ? "fill" : "regular"} />{" "}
          {isFavorite(active) ? "Favorited" : "Favorite"}
        </button>
        {replayLink && (
          <a className="watch-map" aria-label="Watch moment in 2D" href={replayLink}>
            <MapTrifoldIcon size={18} aria-hidden />
            Watch in 2D
          </a>
        )}
      </div>
      <details className="watch-menu">
        <summary>Viewing options</summary>
        <div className="clip-view-options">
          <button className="cinema-toggle" onClick={fullscreen}>
            <CornersOutIcon aria-hidden="true" size={18} />
            Fullscreen
          </button>
          {denied === active.src && <span role="status">Fullscreen unavailable. Try Cinema mode.</span>}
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
            <PictureInPictureIcon aria-hidden size={18} />
            Pop out
          </button>
          {clipCount > 1 && (
            <button className="cinema-toggle" aria-pressed={swipe} onClick={() => setSwipe(!swipe)}>
              {swipe ? "Exit swipe" : "Swipe ↕"}
            </button>
          )}
        </div>
      </details>{" "}
      <HighlightVideo
        onSpeed={(rate) => markSlow(rate === 0.5 ? active.src : "")}
        canAdvance={autoplay && !!next}
        key={"video:" + active.src}
        clip={active}
        play={playSrc === active.src}
        advance={() => {
          if (autoplay && next) play(next);
        }}
      />
      <div className="cut-controls" role="group" aria-label="Navigate clips">
        <button aria-label="Previous clip" disabled={!previous} onClick={() => step(-1)}>
          <CaretLeftIcon weight="bold" />
        </button>
        <span className="clip-counter" role="status">
          {activeIndex + 1} / {clipCount}
        </span>
        <button aria-label="Next clip" disabled={!next} onClick={() => step(1)}>
          <CaretRightIcon weight="bold" />
        </button>
        <button
          className="slow-cut"
          aria-pressed={slow}
          aria-label={slow ? "Normal speed" : "Replay at half speed"}
          onClick={replay}
        >
          <ArrowCounterClockwiseIcon weight="bold" />
          {slow ? "1×" : "0.5×"}
        </button>
        <button
          className="screen-size"
          aria-label={cinema ? "Exit cinema" : "Cinema mode"}
          aria-pressed={cinema}
          onClick={() => {
            setCinema(!cinema);
            requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
          }}
        >
          <MonitorPlayIcon aria-hidden size={18} />
          {cinema ? "Exit" : "Cinema"}
        </button>
      </div>
      <div className="highlight-watch__info" key={active.src} data-reverse={isReverseClip(active)}>
        <img className="clip-scenery" src={mapPhoto(active.map)} alt="" />
        <div>
          {isReverseClip(active) && <span className="reverse-clip-label">Reverse highlight</span>}
          {avatar && (
            <span className="clip-avatar">
              <a href={"#player/" + avatar.steamId} aria-label={"View " + avatar.name + " player report"}>
                <img {...portrait(avatar)} alt="" />
              </a>
            </span>
          )}
          <h2 id="active-highlight" aria-label={clipName(active)}>
            <span>{active.player}</span> <strong>{highlightTitle(active)}</strong>
          </h2>
          <p>
            {active.map && `${mapLabel(active.map)} · `}Round {active.round}
            {active.finishedAt && (
              <>
                {" "}
                · <time dateTime={active.finishedAt}>{matchDate.format(new Date(active.finishedAt))}</time>
              </>
            )}
          </p>
          <p>
            {active.score && scoreLabel(active.score) + " · "}
            {active.gameAudio ? "Game audio · Voice chat muted" : "Silent clip"}
          </p>
          {tags.length > 0 && (
            <ul className="highlight-context" aria-label="Clip details">
              {tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          )}
        </div>
      </div>{" "}
      {temporary && <small role="status">Storage unavailable. Saved for this session only.</small>}
      <div className="watch-next">
        {next && (
          <button className="poster-next" onClick={() => play(next)}>
            <img
              key={next.src}
              alt=""
              src={next.posterSrc || mapPhoto(next.map)}
              width="64"
              height="36"
              onError={(e) => {
                if (e.currentTarget.getAttribute("src") !== mapPhoto(next.map))
                  e.currentTarget.src = mapPhoto(next.map);
              }}
            />
            Up next · {next.player} · {mapLabel(next.map ?? "")} · R{next.round} ▶
          </button>
        )}
        {!cinema && (
          <button
            className="surface-button"
            onClick={() =>
              panel.current?.parentElement
                ?.querySelector<HTMLButtonElement>(".highlight-queue__clip[aria-pressed=true]")
                ?.focus()
            }
          >
            Queue
          </button>
        )}
        {related.length > 0 && (
          <button className="surface-button" onClick={() => run(related)}>
            Play {active.player} run · {related.length + 1}
          </button>
        )}
      </div>
      <details className="clip-social">
        <summary>Similar clips, reactions & voting</summary> <Club key={"club:" + active.src} clip={active} />
        <small className="shortcut-note">N / P · next or previous with the clip panel focused</small>
        <ClipReactions key={"reaction:" + active.src} src={active.src} />
      </details>{" "}
      <div className="highlight-watch__actions">
        {!embedded && (
          <a className="highlight-download" href={`#review-${active.matchId}`}>
            Review match <span aria-hidden="true">→</span>
          </a>
        )}
        <a className="highlight-download" href={active.src} download>
          Download MP4
        </a>
        {!playlist && (
          <SaveClip key={`save-${active.src}`} clip={{ matchId: active.matchId, key: highlightClipKey(active) }} />
        )}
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
  );
}
