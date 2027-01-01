import { mapPhoto } from "../../data/stage";
import { ShuffleIcon } from "@phosphor-icons/react";
import { scoreLabel } from "../../replay/verified-scores";
import { useState } from "react";
import { mapLabel } from "../../data/match-format";
import {
  isReverseClip,
  clipMatchesKind,
  highlightKinds,
  reverseKinds,
  type ClipKind,
} from "../../replay/video-format";
import { matchTime } from "./clip-display";
import type { useHighlightBrowser } from "./useHighlightBrowser";
import type { HighlightMode } from "./highlight-browsing";

const modes = { highlights: "Highlights", reverse: "Reverse highlights", all: "All clips" } as const;
const quickTypes: ClipKind[] = [
  "ace",
  "clutch",
  "one-tap",
  "ninja-defuse",
  "flash-setup",
  "failed-clutch",
  "collapse",
  "whiff",
  "team-flash",
];

export default function HighlightFilters({
  browser,
  embedded,
  playlist,
  matchId,
}: {
  browser: ReturnType<typeof useHighlightBrowser>;
  embedded?: boolean;
  playlist: boolean;
  matchId?: string;
}) {
  const [filtersOpen, toggleFilters] = useState(false);
  const {
    mode,
    onlyFavorites,
    player,
    map,
    match,
    kind,
    round,
    mix,
    order,
    kinds,
    library,
    savedClips,
    clips,
    hasFilters,
    matchOptions,
    mapOptions,
    playerOptions,
    roundOptions,
    byPlayer,
    update,
    clearFilters,
    changeMode,
    changeScope,
    changeMap,
    toggleFavorites,
    exitMix,
  } = browser;
  const reverseCount = browser.base.filter(isReverseClip).length;
  const counts = {
    highlights: browser.base.length - reverseCount,
    reverse: reverseCount,
    all: browser.base.length,
  };
  return (
    <>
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
                  toggleFavorites();
                }}
              >
                ♥ Favorites ({savedClips.length})
              </button>
            )}
            {(Object.keys(modes) as HighlightMode[]).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={!onlyFavorites && value === mode}
                onClick={() => {
                  changeMode(value);
                }}
              >
                {modes[value]}
                {embedded && <span> · {counts[value]}</span>}
              </button>
            ))}
          </div>
        )}
        {!playlist && !embedded && browser.active?.map && (
          <img className="reel-map" alt="" key={browser.active.map} src={mapPhoto(browser.active.map)} />
        )}
      </header>
      {!playlist && (library.length > 0 || hasFilters) && (
        <div className="reel-tools">
          {!embedded && !mix && !matchId && (
            <>
              {mode !== "reverse" && (
                <div role="group" aria-label="Clip order">
                  <button
                    aria-pressed={order === "latest"}
                    onClick={() => update({ order: "latest", selected: "" })}
                  >
                    Latest
                  </button>
                  <button aria-pressed={order === "best"} onClick={() => update({ order: "best", selected: "" })}>
                    Best plays
                  </button>
                </div>
              )}
              {clips.length > 1 && (
                <button
                  className="shuffle-clip"
                  aria-label="Random clip"
                  title="Random clip"
                  onClick={() => {
                    const offset = 1 + Math.floor(Math.random() * (clips.length - 1));
                    browser.select(clips[(browser.activeIndex + offset) % clips.length].src);
                  }}
                >
                  <ShuffleIcon weight="bold" />
                  <span>Random</span>
                </button>
              )}
            </>
          )}
          <button
            className="surface-button clip-filter-toggle"
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => toggleFilters(!filtersOpen)}
          >
            {filtersOpen ? "Hide filters" : hasFilters ? "Edit active filters" : "Filter clips"}
            {(hasFilters || embedded || filtersOpen) && " · " + clips.length}
          </button>
        </div>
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
            exitMix();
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
                  onChange={(event) => changeMap(event.target.value)}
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
                      {clip.score && ` ${scoreLabel(clip.score)}`}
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
                    changeScope(map, match, Number(event.target.value));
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
                onChange={(event) => update({ player: event.target.value })}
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
                onChange={(event) => update({ kind: event.target.value as ClipKind | "" })}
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
                onChange={(event) => update({ order: event.target.value === "best" ? "best" : "latest" })}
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
                  onClick={() => update({ kind: kind === type ? "" : type })}
                >
                  {Object.hasOwn(highlightKinds, type)
                    ? highlightKinds[type as keyof typeof highlightKinds]
                    : reverseKinds[type as keyof typeof reverseKinds]}
                </button>
              ))}
          </div>
        )}
      </div>
    </>
  );
}
