import { useEffect, useState, useRef } from "react";
import type { Player } from "../data/players";
import WeeklyBattle from "./WeeklyBattle";
import { highlightLibrary } from "../replay/videos";
import { isReverseClip, highlightClipKey, highlightTitle } from "../replay/video-format";
import { compareHighlightQuality } from "../replay/highlight-quality";
import { rememberVolume, restoreVolume } from "../replay/volume";
import { renderClips } from "../replay/studio";
import { weeklyCandidates } from "../replay/weekly-battle";
type Clip = (typeof highlightLibrary)[number];
const key = (c: Clip) => c.matchId + "/" + highlightClipKey(c);
const months = [...new Set(highlightLibrary.map((c) => c.finishedAt.slice(0, 7)))];
export default function Studio({ player }: { player: Player }) {
  const film = new URLSearchParams(location.hash.split("?")[1]).has("film");
  const [month, setMonth] = useState(film ? "" : months[0]);
  const [mine, focus] = useState(film),
    [reverse, flip] = useState(false),
    [choice, choose] = useState("");
  const [status, show] = useState(""),
    [working, busy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const picks = highlightLibrary
    .filter(
      (c) =>
        c.finishedAt.startsWith(month) &&
        isReverseClip(c) === reverse &&
        (!mine || c.player.toLowerCase() === player.name.toLowerCase()),
    )
    .sort(compareHighlightQuality);
  const selected = picks.find((c) => key(c) === choice) ?? picks[0];
  const reel = mine
    ? picks.slice(0, 8)
    : picks.filter((c, i) => picks.findIndex((v) => v.player === c.player) === i).slice(0, 8);
  const weekly = weeklyCandidates(highlightLibrary);
  const [duration, length] = useState(0),
    [loop, repeatPreview] = useState(false);
  const [start, from] = useState(0),
    [end, to] = useState(0),
    [slow, speed] = useState(false),
    [repeat, again] = useState(false);
  async function save(vertical: boolean, single = vertical) {
    busy(true);
    controller.current = new AbortController();
    video.current?.pause();
    try {
      await renderClips(
        (single ? [selected] : reel).map((c) => c.src),
        vertical,
        controller.current.signal,
        show,
        {
          labels: (single ? [selected] : reel).map((c) => c.player + "   /   " + highlightTitle(c)),
          ...(single ? { start, end, slow, repeat } : {}),
        },
      );
      show("Download started");
    } catch (e) {
      show(e instanceof Error ? e.message : "Export failed");
    } finally {
      busy(false);
    }
  }
  return (
    <>
      {weekly.length ? <WeeklyBattle clips={weekly} editor={video} /> : <p>No new entries this week.</p>}
      <div className="hub-line">
        <label>
          Month{" "}
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <button aria-pressed={mine} onClick={() => focus(!mine)}>
          {mine ? player.name : "All players"} ↕
        </button>
        <button aria-pressed={reverse} onClick={() => flip(!reverse)}>
          Hall of Shame
        </button>
      </div>
      {selected ? (
        <>
          <h2>
            {selected.player} · {highlightTitle(selected)}
          </h2>
          <video
            onPlay={(e) =>
              e.currentTarget.closest(".hub")?.querySelector<HTMLVideoElement>(".weekly-battle video")?.pause()
            }
            className="studio-player"
            preload="metadata"
            onDurationChange={(e) => {
              if (Number.isFinite(e.currentTarget.duration)) length(e.currentTarget.duration);
            }}
            onLoadedMetadata={(e) => {
              if (Number.isFinite(e.currentTarget.duration)) length(e.currentTarget.duration);
              from(0);
              to(0);
              repeatPreview(false);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (loop && end > start && v.currentTime >= end) v.currentTime = start;
            }}
            onEnded={(e) => {
              if (loop) {
                e.currentTarget.currentTime = start;
                void e.currentTarget.play().catch(() => repeatPreview(false));
              }
            }}
            controls
            playsInline
            key={selected.src}
            ref={(el) => {
              video.current = el;
              restoreVolume(el);
            }}
            onVolumeChange={(e) => rememberVolume(e.currentTarget)}
            poster={selected.posterSrc}
            src={selected.src + "#t=0.1"}
          />
          <div className="hub-line">
            {[0.25, 0.5, 1, 1.5].map((speed) => (
              <button
                key={speed}
                onClick={() => {
                  if (video.current) video.current.playbackRate = speed;
                }}
              >
                {speed}×
              </button>
            ))}
            <a href={"#highlights/" + key(selected)}>Open clip ↗</a>
          </div>
          <article className="hub-card">
            <small>
              {month || "All months"} · {mine ? "Personal top plays" : "Best per player"}
            </small>
            <p>{reel.map((c) => c.player).join(" · ")}</p>
            {working ? (
              <button onClick={() => controller.current?.abort()}>Cancel export</button>
            ) : (
              <nav>
                <button onClick={() => save(false)}>↓ Montage · {reel.length} clips</button>
                <details className="lab">
                  <summary>Edit current clip</summary>
                  <label>
                    In · {start.toFixed(1)} s
                    <input
                      type="range"
                      min="0"
                      max={Math.max(0, duration - 0.1)}
                      step=".1"
                      value={start}
                      onChange={(e) => {
                        from(+e.target.value);
                        if (video.current) video.current.currentTime = +e.target.value;
                      }}
                    />
                  </label>
                  <label>
                    Out · {(end || duration).toFixed(1)} s
                    <input
                      type="range"
                      min=".1"
                      max={duration || 1}
                      step=".1"
                      value={end || duration}
                      onChange={(e) => to(+e.target.value)}
                    />
                  </label>
                  <button
                    disabled={start >= (end || duration)}
                    aria-pressed={loop}
                    onClick={() => {
                      const v = video.current;
                      if (!v) return;
                      if (loop) {
                        v.pause();
                        repeatPreview(false);
                      } else {
                        v.currentTime = start;
                        v.playbackRate = slow ? 0.5 : 1;
                        repeatPreview(true);
                        void v.play().catch(() => repeatPreview(false));
                      }
                    }}
                  >
                    {loop ? "Stop preview" : "Loop trim"}
                  </button>
                  <p>
                    {start < (end || duration)
                      ? "WebM · approximately " +
                        (((end || duration) - start) * ((slow ? 2 : 1) + (repeat ? 2 : 0))).toFixed(1) +
                        " seconds"
                      : "Choose an end after the start"}
                  </p>
                  <label>
                    Start (s)
                    <input type="number" min="0" step=".1" value={start} onChange={(e) => from(+e.target.value)} />
                  </label>
                  <label>
                    End (0 = full)
                    <input type="number" min="0" step=".1" value={end} onChange={(e) => to(+e.target.value)} />
                  </label>
                  <label>
                    <input type="checkbox" checked={slow} onChange={() => speed(!slow)} /> Half speed
                  </label>
                  <label>
                    <input type="checkbox" checked={repeat} onChange={() => again(!repeat)} /> Append slow replay
                  </label>
                  <button disabled={start >= (end || duration)} onClick={() => save(false, true)}>
                    ↓ Landscape
                  </button>
                </details>
                <button disabled={start >= (end || duration)} onClick={() => save(true)}>
                  ↓ Current clip · vertical
                </button>
              </nav>
            )}
            <p>
              Local WebM export in real time. Vertical uses a centered crop. Game audio is included even if preview
              is muted.
            </p>
            <span role="status">{status}</span>
          </article>
          <div className="hub-grid studio-list">
            {picks.map((c) => (
              <button
                key={key(c)}
                aria-pressed={selected === c}
                onClick={() => {
                  choose(key(c));
                  video.current?.scrollIntoView({ block: "center" });
                }}
              >
                {c.posterSrc ? <img loading="lazy" alt="" src={c.posterSrc} /> : null}
                {c.player} · R{c.round}
                <br />
                {highlightTitle(c)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>No clips in this selection.</p>
      )}
    </>
  );
}
