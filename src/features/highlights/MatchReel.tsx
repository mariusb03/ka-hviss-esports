import { PlayIcon, StarIcon } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import ScrollRow from "../../components/ScrollRow";
import { players } from "../../data/players";
import { portrait } from "../../data/stage";
import type { ReviewRound } from "../../data/match-review";
import {
  clipMatchesKind,
  highlightKinds,
  reverseKinds,
  isReverseClip,
  type ClipKind,
} from "../../replay/video-format";
import { compareHighlightQuality } from "../../replay/highlight-quality";
import type { PublishedHighlight } from "../../replay/videos";
import type { useHighlightBrowser } from "./useHighlightBrowser";
import type { HighlightFilters } from "./highlight-browsing";
import "./MatchReel.css";

const kinds = { ...highlightKinds, ...reverseKinds };
export default function MatchReel({
  browser,
  rounds,
  start,
  reset,
}: {
  browser: ReturnType<typeof useHighlightBrowser>;
  rounds: ReviewRound[];
  start: (clip: PublishedHighlight) => void;
  reset: () => void;
}) {
  const { base, active, mode, kind, player, round, onlyFavorites, savedClips } = browser;
  const rail = useRef<HTMLDivElement>(null);
  const best = base.filter((c) => !isReverseClip(c)).sort(compareHighlightQuality)[0];
  const numbers = [...new Set([...rounds.map((r) => r.number), ...base.map((c) => c.round)])].sort(
    (a, b) => a - b,
  );
  const names = [...new Set(base.map((c) => c.player))];
  const reverse = base.filter(isReverseClip).length;
  useEffect(() => {
    const row = rail.current?.querySelector(".reel-rounds");
    const item = row?.querySelector("[aria-current=step]");
    if (!row || !item) return;
    const box = row.getBoundingClientRect(),
      chip = item.getBoundingClientRect();
    if (chip.left < box.left || chip.right > box.right)
      row.scrollLeft += chip.left - box.left - (box.width - chip.width) / 2;
  }, [active?.round, numbers.length]);
  function filter(patch: Partial<HighlightFilters>) {
    reset();
    browser.update({
      selected: "",
      player: "",
      round: undefined,
      kind: "",
      mode: "all",
      onlyFavorites: false,
      order: "latest",
      ...patch,
    });
  }
  const category = onlyFavorites ? "saved" : kind || mode;
  return (
    <div className="match-reel">
      <div className="reel-head">
        <h2 id="highlights-title">Match highlights</h2>
        {!!base.length && (
          <button
            onClick={() => {
              filter({});
              start(base[0]);
            }}
          >
            <PlayIcon weight="fill" aria-hidden="true" /> Play all · {base.length}
          </button>
        )}
      </div>
      {(!!base.length || !!savedClips.length) && (
        <>
          <div className="reel-controls">
            {best && (
              <button
                className="best-shot"
                aria-pressed={active?.src === best.src}
                onClick={() => filter({ mode: "highlights", order: "best", selected: best.src })}
              >
                <StarIcon weight="fill" aria-hidden="true" /> Best play · R{best.round}
              </button>
            )}
            <select
              aria-label="Clip category"
              value={category}
              onChange={(e) => {
                const value = e.target.value;
                if (value === "saved") filter({ onlyFavorites: true });
                else if (value === "highlights" || value === "all" || value === "reverse") filter({ mode: value });
                else filter({ kind: value as ClipKind });
              }}
            >
              <option value="all">All clips ({base.length})</option>
              <option value="highlights">Highlights ({base.length - reverse})</option>
              <option value="reverse">Disasters ({reverse})</option>
              <option value="saved">♥ Favorites ({savedClips.length})</option>
              {(Object.keys(kinds) as ClipKind[]).map((key) => {
                const count = base.filter((c) => clipMatchesKind(c, key)).length;
                return count ? (
                  <option value={key} key={key}>
                    {kinds[key]} ({count})
                  </option>
                ) : null;
              })}
            </select>
            <ScrollRow
              subject="match players"
              role="group"
              aria-label="Match clips by player"
              className="clip-scout"
            >
              {names.map((name) => {
                const member = players.find((p) => p.name.toLowerCase() === name.toLowerCase());
                return (
                  <button
                    key={name}
                    aria-pressed={player === name}
                    onClick={() => filter({ player: player === name ? "" : name })}
                  >
                    {member && <img {...portrait(member)} alt="" />}
                    <span>{name}</span>
                    <b>{base.filter((c) => c.player === name).length}</b>
                  </button>
                );
              })}
            </ScrollRow>
          </div>
          {!!numbers.length && (
            <div ref={rail}>
              <ScrollRow subject="match rounds" className="reel-rounds" role="group" aria-label="Clip timeline">
                {numbers.map((n) => {
                  const clips = base.filter((c) => c.round === n);
                  const winner = rounds.find((r) => r.number === n)?.winner;
                  return (
                    <button
                      key={n}
                      data-result={winner}
                      disabled={!clips.length}
                      aria-label={
                        "Round " +
                        n +
                        " · " +
                        clips.length +
                        " clips" +
                        (winner === "main" ? " · won" : winner === "opponent" ? " · lost" : "")
                      }
                      aria-current={active?.round === n ? "step" : undefined}
                      aria-pressed={round === n}
                      onClick={() => filter({ round: n === round ? undefined : n })}
                    >
                      {n}
                      {!!clips.length && <PlayIcon weight="fill" aria-hidden="true" />}
                    </button>
                  );
                })}
              </ScrollRow>
            </div>
          )}
          {(round || player || kind || onlyFavorites || mode === "reverse") && (
            <button className="reel-reset" onClick={() => filter({})}>
              Clear{" "}
              {round
                ? "round " + round
                : player || (kind ? kinds[kind] : onlyFavorites ? "favorites" : "disasters")}{" "}
              ×
            </button>
          )}
        </>
      )}
    </div>
  );
}
