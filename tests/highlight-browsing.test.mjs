import assert from "node:assert/strict";
import test from "node:test";
import {
  browseHighlights,
  changeHighlightMode,
  changeHighlightScope,
  clearHighlightFilters,
  initialHighlightFilters,
  mixHighlightFilters,
} from "../src/features/highlights/highlight-browsing.ts";

function clip(src, { kind = "ace", player = "A", matchId = "first", map = "de_nuke", round = 1, kills = 5 } = {}) {
  return { src, kind, player, matchId, map, round, kills };
}

const ace = clip("ace");
const oneTap = clip("one-tap", { kind: "one-tap", kills: 1, round: 2 });
const reverse = clip("whiff", { kind: "whiff", kills: 0, round: 2 });
const other = clip("other", { matchId: "second", map: "de_mirage", round: 3, player: "B" });
const library = [oneTap, ace, reverse, other];
const initial = (change = {}) =>
  initialHighlightFilters({ initialMode: "highlights", initialMatch: "", ...change });
const browse = (filters, { base = library, shared, favorite = () => false } = {}) =>
  browseHighlights(base, filters, shared, favorite);

test("embedded and shared highlight initialization keeps the requested match, round and clip", () => {
  const filters = initial({ initialMatch: "first", initialRound: 2, sharedClip: reverse });
  assert.equal(filters.mode, "reverse");
  assert.equal(filters.order, "latest");
  assert.equal(filters.match, "first");
  assert.equal(filters.round, 2);
  assert.equal(filters.selected, reverse.src);
  const result = browse(filters, { base: [oneTap], shared: reverse });
  assert.deepEqual(result.library, [reverse, oneTap]);
  assert.deepEqual(result.clips, [reverse]);
  assert.equal(result.active, reverse);
  assert.equal(result.activeIndex, 0);
  assert.equal(browse(filters, { shared: reverse }).library.length, library.length);
});

test("scope changes reset rounds across matches and retain only compatible filters", () => {
  const filters = { ...initial({ initialMatch: "first", initialRound: 2 }), player: "A", kind: "one-tap" };
  assert.deepEqual(changeHighlightScope(filters, library, "de_nuke", "first"), { ...filters, map: "de_nuke" });
  const nextRound = changeHighlightScope(filters, library, "de_nuke", "first", 1);
  assert.equal(nextRound.round, 1);
  assert.equal(nextRound.player, "A");
  assert.equal(nextRound.kind, "");
  const nextMatch = changeHighlightScope(filters, library, "de_mirage", "second", 3);
  assert.equal(nextMatch.round, undefined);
  assert.equal(nextMatch.player, "");
  assert.equal(nextMatch.kind, "");
  assert.equal(changeHighlightScope(filters, library, "", "first", 0).round, undefined);
});

test("reverse mode restores latest order, revalidates scope and keeps the selection for a possible return", () => {
  const filters = { ...initial(), mode: "all", order: "best", kind: "ace", player: "A", selected: ace.src };
  assert.equal(changeHighlightMode(filters, "all", library), filters);
  const switched = changeHighlightMode(filters, "reverse", library);
  assert.equal(switched.order, "latest");
  assert.equal(switched.kind, "");
  assert.equal(switched.player, "A");
  assert.equal(switched.selected, ace.src);
  assert.equal(browse(switched).active, reverse);
  const all = changeHighlightMode(switched, "all", library);
  assert.deepEqual(browse(all).clips, [oneTap, ace, reverse]);
  assert.equal(browse(all).active, ace);
});

test("favorites, empty results and no-wrap navigation use the current ordered clip sequence", () => {
  const best = browse({ ...initial(), order: "best", selected: oneTap.src });
  assert.equal(best.active, oneTap);
  assert.equal(best.previous, other);
  assert.equal(best.next, undefined);
  const filters = { ...initial(), onlyFavorites: true, selected: reverse.src };
  const favorite = browse(filters, { favorite: (clip) => clip !== reverse && clip !== oneTap });
  assert.deepEqual(favorite.savedClips, [ace, other]);
  assert.equal(favorite.active, ace);
  assert.equal(favorite.previous, undefined);
  assert.equal(favorite.next, other);
  const empty = browse({ ...filters, round: 99 }, { favorite: () => true });
  assert.equal(empty.active, undefined);
  assert.equal(empty.activeIndex, -1);
  assert.equal(empty.next, undefined);
});

test("a supplied playlist keeps its order and starting a mix clears filters without changing sort", () => {
  const playlist = [reverse, oneTap, ace];
  assert.equal(initial({ playlist, sharedClip: reverse }).mode, "all");
  assert.deepEqual(browse(initial({ playlist }), { base: playlist }).clips, playlist);
  const filters = {
    ...initial({ initialMatch: "first", initialRound: 1 }),
    order: "best",
    excludeSeen: [ace.src],
    onlyFavorites: true,
    player: "B",
  };
  assert.deepEqual(clearHighlightFilters(filters), { ...initial(), order: "best", round: undefined });
  const mix = mixHighlightFilters(filters, reverse);
  assert.deepEqual(mix, { ...initial(), order: "best", mode: "all", selected: reverse.src });
  assert.equal(browse(mix, { base: playlist }).active, reverse);
});

test("best per match ranks within the current filters and resets for reverse clips", () => {
  const filters = { ...initial(), order: "per-match" };
  assert.deepEqual(browse(filters).clips, [ace, other]);
  assert.deepEqual(browse({ ...filters, kind: "one-tap" }).clips, [oneTap]);
  const reverseOnly = changeHighlightMode(filters, "reverse", library);
  assert.equal(reverseOnly.order, "latest");
  assert.deepEqual(browse(reverseOnly).clips, [reverse]);
});
