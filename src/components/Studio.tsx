import { useEffect, useState, useRef } from "react";
import type { Player } from "../data/players";
import { players } from "../data/players";
import { highlightLibrary } from "../replay/videos";
import { isReverseClip, highlightClipKey, highlightTitle } from "../replay/video-format";
import { compareHighlightQuality } from "../replay/highlight-quality";
import { rememberVolume, restoreVolume } from "../replay/volume";
import { renderClips } from "../replay/studio";
import { weekStart } from "../data/hub";
type Clip = (typeof highlightLibrary)[number];
const key = (c: Clip) => c.matchId + "/" + highlightClipKey(c);
const months = [...new Set(highlightLibrary.map((c) => c.finishedAt.slice(0, 7)))];
function Ballot({ clips, player }: { clips: Clip[]; player: Player }) {
  const storage = "nupix:ballot:" + weekStart(new Date(clips[0].finishedAt));
  const [token, setToken] = useState("");
  const [notice, note] = useState("");
  const [votes, vote] = useState<Record<string, string>>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(storage) ?? "{}");
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  });
  function record(id: string, ref: string) {
    if (!players.some((p) => p.steamId === id) || !clips.some((c) => key(c) === ref)) {
      note("Invalid vote or different week.");
      return;
    }
    const next = { ...votes, [id]: ref };
    vote(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      note("Vote saved on this device.");
    } catch {
      note("Session only.");
    }
  }
  const tally = clips.map((c) => players.filter((p) => votes[p.steamId] === key(c)).length);
  const high = Math.max(...tally);
  return (
    <details className="hub-card">
      <summary>Clip of the week · week of {storage.slice(13, 23)} UTC</summary>
      <p>
        Friendly team ballot. Choose your name above, vote, then send your code to the host. The host imports each
        code to tally on one device. Names are unverified. A later vote replaces the same player’s choice.
      </p>
      {high > 0 && (
        <p>
          Leading ·{" "}
          {clips
            .filter((_, i) => tally[i] === high)
            .map((c) => c.player + " R" + c.round)
            .join(" + ")}{" "}
          ({high})
        </p>
      )}
      {clips.map((c) => (
        <div className="hub-line" key={key(c)}>
          <a href={"#highlights/" + key(c)}>
            {c.player} · R{c.round} · {highlightTitle(c)}
          </a>
          <button
            aria-pressed={votes[player.steamId] === key(c)}
            onClick={() => {
              record(player.steamId, key(c));
              setToken(player.steamId + "|" + key(c));
            }}
          >
            Vote · {players.filter((p) => votes[p.steamId] === key(c)).length}
          </button>
        </div>
      ))}
      <div className="hub-line">
        <input
          aria-label="Vote code"
          placeholder="Paste vote code"
          value={token}
          maxLength={120}
          onChange={(e) => setToken(e.target.value)}
        />
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(token);
              note("Copied");
            } catch {
              note("Copy the text from the field.");
            }
          }}
          disabled={!token}
        >
          Copy
        </button>
        <button
          onClick={() => {
            const [id, ref] = token.trim().split("|");
            record(id, ref);
          }}
        >
          Import vote
        </button>
      </div>
      <p role="status">{notice}</p>
    </details>
  );
}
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
  const lastWeek = weekStart(new Date(highlightLibrary.find((c) => !isReverseClip(c))?.finishedAt ?? 0));
  const weekly = highlightLibrary
    .filter((c) => !isReverseClip(c) && c.finishedAt >= lastWeek)
    .sort(compareHighlightQuality)
    .slice(0, 5);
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
      {weekly.length ? <Ballot clips={weekly} player={player} /> : <p>No new entries this week.</p>}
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
