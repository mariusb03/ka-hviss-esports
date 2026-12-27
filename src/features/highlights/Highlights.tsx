import { publicationStatus } from "../../replay/publication-status";
import { scoreLabel } from "../../replay/verified-scores";
import ScrollRow from "../../components/ScrollRow";
import { History, Mixes } from "../../components/ClipClub";
import { Tile } from "../../components/ClipGallery";
import ClipLineup from "../../components/ClipLineup";
import { mapPhoto } from "../../data/stage";
import { useEffect, useMemo, useRef, useState } from "react";
import { mapLabel } from "../../data/match-format";
import { hasHighlightScan, sharedHighlight, type PublishedHighlight } from "../../replay/videos";
import { canRecordHighlight } from "../../replay/video-format";
import { compareHighlightQuality } from "../../replay/highlight-quality";
import { clipName, matchTime } from "./clip-display";
import HighlightFilters from "./HighlightFilters";
import HighlightStage from "./HighlightStage";
import HighlightQueue from "./HighlightQueue";
import type { HighlightMode } from "./highlight-browsing";
import { useClipReturn } from "./useClipReturn";
import { useHighlightBrowser } from "./useHighlightBrowser";
import "./Highlights.css";
import "./ClipStage.css";

export default function Highlights({
  shared,
  initialMatch = "",
  initialMode = "highlights",
  matchId,
  matchMode,
  initialRound,
  finishedAt: matchFinishedAt,
  embedded,
  playlist,
}: {
  shared?: { id: string; key: string } | null;
  initialMatch?: string;
  initialMode?: HighlightMode;
  matchId?: string;
  matchMode?: string;
  finishedAt?: string;
  embedded?: boolean;
  initialRound?: number;
  playlist?: PublishedHighlight[];
}) {
  const sharedClip = useMemo(() => (shared ? (sharedHighlight(shared.id, shared.key) ?? null) : shared), [shared]);
  const { saved, remember } = useClipReturn(!embedded && !playlist && !matchId);
  const browser = useHighlightBrowser(
    { sharedClip, initialMatch, initialMode, matchId, initialRound, playlist },
    saved,
  );
  const {
    active,
    activeIndex,
    clips,
    mode,
    map,
    match,
    order,
    hasFilters,
    matchOptions,
    changeScope,
    base,
    onlyFavorites,
    savedClips,
    previous,
    next,
  } = browser;
  const [now] = useState(Date.now);
  const [cinema, setCinema] = useState(false);
  const [swipe, setSwipe] = useState(false);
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
  function play(clip: PublishedHighlight) {
    setPlaySrc(clip.src);
    browser.select(clip.src);
  }
  const showDiscovery = !embedded && !playlist && !matchId && !(initialMatch && match);
  const weekly =
    showDiscovery && !hasFilters && mode === "highlights"
      ? clips
          .filter((c) => c.finishedAt && Date.parse(c.finishedAt) >= now - 604800000)
          .sort(compareHighlightQuality)[0]
      : undefined;
  const finishedAt = matchFinishedAt ?? base[0]?.finishedAt;
  const publication = publicationStatus({
    count: base.length,
    replay: false,
    scanned: !!matchId && hasHighlightScan(matchId),
    mode: matchMode,
    finishedAt,
  });
  const categoryName =
    mode === "reverse" ? "Latest reverse highlights" : order === "best" ? "Best plays" : "Up next";

  return (
    <section
      onClickCapture={(event) => remember(event, browser.selection)}
      data-reverse={mode === "reverse"}
      className={`highlights-page${embedded ? " highlights-page--embedded" : ""}`}
      aria-labelledby="highlights-title"
    >
      <HighlightFilters browser={browser} embedded={embedded} playlist={!!playlist} matchId={matchId} />
      {sharedClip === null && (
        <p className="highlight-empty highlight-unavailable" role="status">
          That shared highlight is unavailable.
        </p>
      )}

      {active ? (
        <div className="highlight-layout" data-cinema={cinema}>
          <HighlightStage
            active={active}
            activeIndex={activeIndex}
            clipCount={clips.length}
            next={next}
            previous={previous}
            panel={panel}
            cinema={cinema}
            setCinema={setCinema}
            swipe={swipe}
            setSwipe={setSwipe}
            autoplay={autoplay}
            playSrc={playSrc}
            play={play}
            isFavorite={browser.isFavorite}
            toggle={browser.toggle}
            temporary={browser.temporary}
            embedded={embedded}
            playlist={!!playlist}
          />
          <HighlightQueue
            active={active}
            clips={clips}
            title={
              playlist
                ? "Collection order"
                : hasFilters
                  ? "Matching clips"
                  : matchId && order === "latest"
                    ? "Match clips"
                    : categoryName
            }
            autoplay={autoplay}
            onAutoplayChange={(enabled) => {
              setAutoplay(enabled);
              setPlaySrc("");
            }}
            select={(clip) => {
              browser.select(clip.src);
              if (panel.current && panel.current.getBoundingClientRect().top < 0) {
                panel.current.scrollIntoView({ block: "start", behavior: "instant" });
                panel.current.focus({ preventScroll: true });
              }
            }}
          />
        </div>
      ) : (
        <p className="highlight-empty" role="status">
          {onlyFavorites && !savedClips.length
            ? "Select Favorite on any clip to save it here."
            : hasFilters
              ? "No clips match those filters."
              : matchId && !base.length
                ? publication.clipLabel
                : mode === "reverse"
                  ? "No reverse highlights have been published yet."
                  : "No highlights have been published for this selection."}
          {matchId &&
            !base.length &&
            finishedAt &&
            Number.isFinite(Date.parse(finishedAt)) &&
            !canRecordHighlight(finishedAt) && (
              <>
                {" "}
                · <a href="#import">Import an older demo for local review</a>
              </>
            )}
        </p>
      )}

      {showDiscovery && matchOptions.length > 1 && (
        <ScrollRow subject="matches" className="clip-strip" role="group" aria-label="Browse clips by match">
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
                {c.map && mapLabel(c.map)} {scoreLabel(c.score)}
                <small>{c.finishedAt && matchTime.format(new Date(c.finishedAt))}</small>
              </span>
            </button>
          ))}
        </ScrollRow>
      )}
      {showDiscovery && (
        <>
          <History />
          <Mixes
            pick={(list) => {
              browser.startMix(list);
              setPlaySrc(list[0].src);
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
            browser.select(weekly.src);
            panel.current?.scrollIntoView({ block: "center" });
          }}
        >
          Clip of the week · {clipName(weekly)} · Round {weekly.round}
        </button>
      )}
      {active && showDiscovery && !cinema && clips.length > 1 && (
        <ScrollRow as="section" subject="featured clips" className="reel-row" aria-label="Featured clips">
          {clips.slice(0, 8).map((c) => (
            <button
              key={c.src}
              className="film-tile"
              aria-pressed={active.src === c.src}
              onClick={() => {
                browser.select(c.src);
                panel.current?.scrollIntoView({ block: "start" });
                panel.current?.focus({ preventScroll: true });
              }}
            >
              <Tile clip={c} />
            </button>
          ))}
        </ScrollRow>
      )}
      {active && showDiscovery && <ClipLineup key={active.matchId} clip={active} />}
      {!playlist && (!matchId || publication.canRequest) && (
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
