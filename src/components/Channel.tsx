import { mapPhoto } from "../data/stage";
import ScrollRow from "./ScrollRow";
import { useState } from "react";
import { highlightLibrary, type PublishedHighlight } from "../replay/videos";
import { highlightTitle, isReverseClip } from "../replay/video-format";
import { compareHighlightQuality } from "../replay/highlight-quality";
import { rememberVolume, restoreVolume } from "../replay/volume";
import { favoriteKey, useFavorites } from "./useFavorites";
import { formatMapName } from "../data/match-format";
export function Channel({ clips, autoStart = false }: { clips: PublishedHighlight[]; autoStart?: boolean }) {
  const [cursor, go] = useState(0),
    [started, start] = useState(autoStart),
    [fail, error] = useState(false);
  if (!clips.length)
    return (
      <p>
        No clips in this channel. <a href="#highlights">Browse highlights →</a>
      </p>
    );
  const i = cursor % clips.length,
    c = clips[i],
    next = clips[(i + 1) % clips.length];
  function select(n: number) {
    error(false);
    start(true);
    go((n + clips.length) % clips.length);
  }
  return (
    <section className="channel">
      <small>
        NU / TV · {i + 1} of {clips.length}
      </small>
      <h2>
        {c.player} · {highlightTitle(c)}
      </h2>
      <video
        aria-label={c.player + " " + highlightTitle(c)}
        key={c.src}
        ref={restoreVolume}
        controls
        playsInline
        preload="metadata"
        poster={c.posterSrc || mapPhoto(c.map)}
        src={c.src}
        autoPlay={started}
        loop={clips.length === 1}
        onError={() => error(true)}
        onVolumeChange={(e) => rememberVolume(e.currentTarget)}
        onEnded={() => select(i + 1)}
      />
      {fail && <p role="alert">This clip couldn’t load. Skip to the next one.</p>}
      <div className="pills">
        <button disabled={clips.length < 2} onClick={() => select(i - 1)}>
          ← Previous
        </button>
        <button disabled={clips.length < 2} onClick={() => select(i + 1)}>
          Next → {next.player} · {formatMapName(next.map)}
        </button>
        <a href={"#highlights/" + favoriteKey(c)}>Open clip ↗</a>
      </div>
      <small>Press play to watch continuously. The queue loops.</small>
      <ScrollRow subject="channels" className="rail">
        {Array.from({ length: Math.min(6, clips.length) }, (_, j) => {
          const k = (i + j) % clips.length,
            v = clips[k];
          return (
            <button key={v.src} aria-pressed={i === k} onClick={() => select(k)}>
              {v.posterSrc && <img src={v.posterSrc} alt="" />}
              {v.player} · R{v.round}
            </button>
          );
        })}
      </ScrollRow>
    </section>
  );
}
export default function TV() {
  const [mode, set] = useState("Best"),
    [who, pick] = useState("");
  const { favorites } = useFavorites();
  const clips = highlightLibrary.filter(
    (c) =>
      (!who || c.player === who) &&
      (mode === "Favorites" ? favorites.has(favoriteKey(c)) : isReverseClip(c) === (mode === "Bloopers")),
  );
  if (mode === "Best") clips.sort(compareHighlightQuality);
  return (
    <>
      <div className="pills">
        {["Best", "Latest", "Bloopers", "Favorites"].map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => set(m)}>
            {m}
          </button>
        ))}
        <select aria-label="TV player" value={who} onChange={(e) => pick(e.target.value)}>
          <option value="">All players</option>
          {[...new Set(highlightLibrary.map((c) => c.player))].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <Channel key={mode + who} clips={clips} />
    </>
  );
}
