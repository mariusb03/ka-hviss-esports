import assert from "node:assert/strict";
import test from "node:test";
import { players } from "../shared/players.ts";
import { HttpError } from "../src/data/http.ts";
import { recentPreview, rememberRecentMatches } from "../src/data/team-match.ts";
import { browseMatches, defaultMatchFilters } from "../src/features/matches/match-browsing.ts";
import { matchSummaryQuery, reviewDataState } from "../src/features/matches/review-data.ts";

const [first, second, absent] = players;
const game = (id, map, player, score) => ({
  id,
  map_name: map,
  data_source: "matchmaking",
  finished_at: "2026-12-15T16:00:00.000Z",
  stats: [player, player === first ? second : first].map(({ steamId }) => ({
    steam64_id: steamId,
    initial_team_number: 2,
  })),
  team_scores: score?.map((value, i) => ({ score: value, team_number: i + 2 })),
});
const ongoing = { loading: true };
const resource = (data) => ({ loading: false, data });
const failed = (status) => ({ loading: false, error: new HttpError(status) });

test("recent matches suppress detail requests only for their own exact ID", (t) => {
  const cached = game("recent", "de_nuke", first, [13, 1]);
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  rememberRecentMatches([cached], 45000);
  t.after(() => rememberRecentMatches([], 0));
  assert.deepEqual(matchSummaryQuery("recent"), { cached, source: undefined });
  assert.deepEqual(matchSummaryQuery("archive"), { cached: undefined, source: "/api/matches?match=archive" });
  t.mock.timers.tick(45000);
  assert.equal(matchSummaryQuery("recent").source, "/api/matches?match=recent");
  rememberRecentMatches([cached], 90000);
  rememberRecentMatches([game("new", "de_mirage", second, [13, 11])], 90000);
  assert.equal(matchSummaryQuery("recent").source, "/api/matches?match=recent");
});

test("review data keeps summary and replay failures independent and retains the fallback order", () => {
  const clips = [{ map: "de_ancient", finishedAt: "clip-date" }];
  const demo = { map: "de_nuke" };
  assert.deepEqual(reviewDataState(failed(404), resource(demo), clips), {
    summaryStatus: "missing",
    demoStatus: "ready",
    map: "de_nuke",
    finishedAt: "clip-date",
    mode: undefined,
  });
  const match = game("recent", "de_mirage", first, [0, 13]);
  assert.deepEqual(reviewDataState(resource(match), failed(503), clips), {
    summaryStatus: "ready",
    demoStatus: "error",
    map: "de_mirage",
    finishedAt: match.finished_at,
    mode: "matchmaking",
  });
  assert.equal(reviewDataState(ongoing, failed(404), clips).summaryStatus, "loading");
  assert.equal(reviewDataState(failed(503), ongoing, clips).demoStatus, "loading");
  assert.equal(reviewDataState(failed(503), ongoing, clips).summaryStatus, "error");
  assert.equal(reviewDataState(resource(), resource(), clips).demoStatus, "missing");
  assert.equal(reviewDataState(resource(), resource(), clips).map, "de_ancient");
  assert.equal(reviewDataState(resource(), resource(), []).map, "");
});

test("match browsing keeps feed order, ties and unknowns while intersecting all four filters", () => {
  const recent = [
    game("draw", "de_nuke", first, [12, 12]),
    game("unknown", "de_nuke", second),
    game("win", "de_mirage", first, [13, 0]),
    game("loss", "de_nuke", first, [0, 13]),
  ];
  const replayIds = new Set(["draw", "loss"]);
  const browse = (changes = {}) =>
    browseMatches(recent, { ...defaultMatchFilters, ...changes }, (id) => replayIds.has(id));
  assert.deepEqual(browse().visibleMatches, recent);
  assert.equal(browse().filtered, false);
  assert.deepEqual(browse().availableMaps, ["de_mirage", "de_nuke"]);
  assert.deepEqual(browse().availablePlayers, [first, second]);
  assert.deepEqual(
    browse({ map: "de_nuke", roster: first.steamId, replaysOnly: true }).visibleMatches.map((g) => g.id),
    ["draw", "loss"],
  );
  assert.deepEqual(
    browse({ outcome: "Draw", replaysOnly: true }).visibleMatches.map((g) => g.id),
    ["draw"],
  );
  assert.deepEqual(
    browse({ outcome: "Unknown" }).visibleMatches.map((g) => g.id),
    ["unknown"],
  );
  assert.deepEqual(browse({ outcome: "Win", map: "de_nuke", replaysOnly: true }).visibleMatches, []);
  const restored = browse({ map: "de_train", roster: absent.steamId });
  assert.equal(restored.filtered, true);
  assert.deepEqual(restored.visibleMatches, []);
  assert.deepEqual(restored.availablePlayers, [first, second, absent]);
  assert.deepEqual(restored.availableMaps, ["de_mirage", "de_nuke", "de_train"]);
});

import { matchTags } from "../src/features/matches/match-tags.ts";
test("story filters need verified results and search works on roster aliases", () => {
  const g = game("win", "de_mirage", first, [13, 11]);
  const rounds = Array.from({ length: 24 }, (_, i) => ({ number: i + 1, winner: i < 11 ? "opponent" : "main" }));
  assert.deepEqual(matchTags(g, rounds, 32), ["Close game", "Upset", "Comeback"]);
  assert.deepEqual(matchTags(g, rounds.slice(1)), ["Close game"]);
  assert.deepEqual(matchTags(game("ot", "de_nuke", second, [13, 16])), ["Overtime"]);
  const tags = new Map([[g.id, matchTags(g, rounds)]]);
  const selected = (query, badge) =>
    browseMatches([g], { ...defaultMatchFilters, query, badge }, () => false, tags).visibleMatches;
  assert.deepEqual(selected(first.name, "Comeback"), [g]);
  assert.deepEqual(selected("MIRAGE", "Lost lead"), []);
  assert.deepEqual(selected("mirage", "Close game"), [g]);
});

test("a temporary preview never suppresses a detail lookup or crosses match IDs", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  t.after(() => rememberRecentMatches([], 0));
  const row = game("recent", "de_mirage", first, [11, 13]);
  rememberRecentMatches([row], 0);
  assert.equal(recentPreview("recent"), row);
  assert.equal(recentPreview("other"), undefined);
  assert.equal(matchSummaryQuery("recent").source, "/api/matches?match=recent");
  t.mock.timers.tick(300000);
  assert.equal(recentPreview("recent"), undefined);
});
