import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";
import { archivePreview, dashboardArchivePlugin, dashboardClips } from "../scripts/dashboard-archive-plugin.ts";
import { clipPreview } from "../src/data/dashboard.ts";
import { formatDate, formatMapName, mapRadar } from "../src/data/match-format.ts";
import { players } from "../src/data/players.ts";
import { matchSummary } from "../src/data/team-match.ts";
import { parseRoute } from "../src/routes.ts";

test("Vite dev resolves the dashboard archive without importing its directory", async (t) => {
  const server = await createServer({
    configFile: false,
    envDir: false,
    plugins: [dashboardArchivePlugin()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());

  const result = await server.transformRequest("virtual:nupix-dashboard-archive");
  assert.match(result.code, /^export default /);
  const preview = JSON.parse(result.code.slice("export default ".length));
  assert.ok(preview.matchCount > 0);
  assert.ok(preview.leaders.length > 0);
});

test("the default route and logo open Home while both match links open Matches", () => {
  for (const view of ["", "home"]) assert.deepEqual(parseRoute(view), { page: "home", active: "home" });
  for (const view of ["matches", "match-list"]) {
    assert.deepEqual(parseRoute(view), { page: "matches", active: "matches" });
  }
});

test("dashboard links preserve the active page and highlight mode", () => {
  for (const reverse of [false, true]) {
    const route = parseRoute(reverse ? "highlights?view=reverse" : "highlights");
    assert.equal(route.page, "highlights");
    assert.equal(route.active, "highlights");
    assert.equal(route.reverse, reverse);
  }
  assert.deepEqual(parseRoute("teams"), { page: "team", active: "teams", ratings: false });
  assert.deepEqual(parseRoute("leaderboards"), { page: "leaderboards", active: "leaderboards" });
});

test("deep links retain clip scope, shared collections, notes, maps and player choices", () => {
  const id = "6c9e5f8d-c9c8-4da8-94ec-ddff8cc2173c";
  const link = parseRoute(`highlights/${id}/12-69984-2?view=reverse&match=${id}`);
  assert.equal(link.match, id);
  assert.equal(link.reverse, true);
  assert.deepEqual(link.clip, { id, key: "12-69984-2" });
  assert.deepEqual(parseRoute("collections?id=abc&share=a%2Bb"), {
    page: "collections",
    active: "highlights",
    id: "abc",
    share: "a+b",
  });
  assert.deepEqual(parseRoute("playbook?view=notes&map=de_nuke&share=a%2Bb"), parseRoute("matches"));
  assert.equal(parseRoute("import").page, "import");
  assert.equal(parseRoute("map-prep?map=de_nuke").map, "de_nuke");
  assert.equal(parseRoute("ratings").ratings, true);
  const [first, second] = players;
  assert.equal(parseRoute("player/" + second.steamId).player, second);
  const pair = parseRoute(`compare/${second.steamId}/${first.steamId}`);
  assert.equal(pair.left, second);
  assert.equal(pair.right, first);
});

test("clip previews follow the gallery's latest order and handle an absent poster or category", () => {
  const regular = { name: "Ada", kills: 3 };
  const reverse = { kind: "whiff", name: "Lin", kills: 0 };
  const clips = [reverse, regular, { kind: "ace" }, { kind: "teamkill" }, { kind: "failed-clutch" }];
  assert.deepEqual(clipPreview(clips, false), { count: 2, latest: regular });
  assert.deepEqual(clipPreview(clips, true), { count: 3, latest: reverse });
  assert.deepEqual(clipPreview([], false), { count: 0, latest: undefined });
  assert.deepEqual(clipPreview([regular], true), { count: 0, latest: undefined });
});

test("the build-time dashboard keeps current clip counts, order and match links without a digest payload", () => {
  const clip = { round: 1, momentMs: 9000, poster: true, name: "Ada", kills: 2 };
  const reverse = { ...clip, kind: "whiff", name: "Lin", sequence: 2, poster: false };
  const preview = dashboardClips([
    ["legacy-unlisted", clip],
    ["legacy", { ...clip, map: "de_inferno", finishedAt: "2026-12-11" }],
    ["older", { version: 2, map: "de_mirage", finishedAt: "2026-12-12", clips: [clip] }],
    [
      "newer",
      {
        version: 3,
        map: "de_nuke",
        finishedAt: "2026-12-13",
        clips: [clip],
        reverseClips: [reverse],
        previousClips: [clip],
      },
    ],
    ["invalid-date", { version: 3, map: "de_nuke", finishedAt: "", clips: [clip] }],
  ]);
  assert.deepEqual(preview.highlights, {
    count: 3,
    latest: {
      posterSrc: "/highlight-videos/newer/v3/round-1-9000.jpg",
      title: "Ada · 2 kills",
      round: 1,
      map: "de_nuke",
    },
  });
  assert.deepEqual(preview.reverse, {
    count: 1,
    latest: { title: "Lin · Big whiff", map: "de_nuke", round: 1, posterSrc: undefined },
  });
  assert.equal("digestClips" in preview, false);
  assert.equal(preview.moments.newer.href, "#highlights/newer/1-9000?match=newer");
  assert.equal(preview.moments.older.href, "#highlights/older/1-9000?match=older");
  assert.equal(preview.moments.legacy.href, "#highlights/legacy/1-9000?match=legacy");
});

test("the summary keeps zero scores, team orientation and unknown results", () => {
  const stats = players.slice(0, 2).map(({ steamId }) => ({ steam64_id: steamId, initial_team_number: 3 }));
  const main = { team_number: 3, score: 0 };
  const opponent = { team_number: 2, score: 13 };
  assert.deepEqual(matchSummary({ stats, team_scores: [opponent, main] }), {
    main,
    score: "0–13",
    outcome: "Loss",
  });
  assert.deepEqual(matchSummary({ stats }), { main: undefined, score: "—", outcome: "Unknown" });
  assert.equal(mapRadar("de_ancient"), "/replay-maps/ancient.png");
  assert.equal(mapRadar("de_missing"), undefined);
  assert.equal(mapRadar(null), undefined);
  assert.equal(formatMapName(undefined), "—");
  assert.equal(formatDate("invalid", "en-GB"), "—");
  assert.match(formatDate("2026-12-01T12:00:00Z", "en-GB"), /Dec.*13:00/);
});

test("archive preview counts merged games, excludes missing metrics and includes tied leaders", () => {
  assert.deepEqual(archivePreview([]), { matchCount: 0, leaders: [] });
  const stats = players.slice(0, 2).map(({ steamId }) => ({ steam64_id: steamId, multi5k: 1 }));
  const game = { id: "a", key: "first", finishedAt: "2026-12-01", stats };
  const alias = { ...game, id: "b" };
  const another = { ...game, id: "c", key: "second" };
  const preview = archivePreview([game, alias, another, { ...game, id: "d", key: "bad", finishedAt: "" }]);
  assert.equal(preview.matchCount, 2);
  assert.deepEqual(preview.leaders, [
    {
      label: "Aces",
      names: players
        .slice(0, 2)
        .map((p) => p.name)
        .sort((a, b) => a.localeCompare(b))
        .join(", "),
      value: "2",
    },
  ]);
});

test("Home picks the best play for a selected match and keeps the latest fallback distinct", () => {
  const clips = [
    { round: 1, momentMs: 1200, name: "Lin", kills: 2 },
    { round: 2, momentMs: 2300, name: "Ada", kills: 5, kind: "ace" },
  ];
  const { moments, fallback } = dashboardClips([
    ["match", { version: 3, map: "de_mirage", finishedAt: "2026-12-13", clips }],
  ]);
  assert.equal(moments.match.round, 2);
  assert.equal(fallback.round, 1);
  assert.match(moments.match.src, /\.mp4$/);
});

import { tier, ratingSummary, premierTrend } from "../src/features/home/ratings.ts";
test("Premier colors advance every 5000 and stop at gold", () => {
  assert.deepEqual([1, 4999, 5000, 9999, 10000, 15000, 20000, 25000, 30000, 35000].map(tier), [
    "gray",
    "gray",
    "light-blue",
    "light-blue",
    "blue",
    "purple",
    "fuchsia",
    "red",
    "gold",
    "gold",
  ]);
});
test("Premier range includes ties and excludes missing and invalid ratings", () => {
  const rows = [10000, null, 0, NaN, 10000, 7000].map((currentRating, i) => ({
    steamId: players[i].steamId,
    currentRating,
  }));
  assert.equal(ratingSummary(rows.slice(1, 4)), undefined);
  const { rated, ...summary } = ratingSummary(rows);
  assert.equal(rated.length, 3);
  assert.deepEqual(summary, { best: 10000, lowest: 7000, average: 9000, spread: 3000 });
});

test("Premier card trends require current evidence and show at most ten actual changes", () => {
  const history = Array.from({ length: 14 }, (_, i) => ({ rating: 10000 + i * 100 }));
  const trend = (currentRating, points = history) => premierTrend({ currentRating, history: points });
  assert.equal(trend(11300).change, 1000);
  assert.equal(trend(11300).games, 10);
  assert.deepEqual(trend(10100, history.slice(0, 2)), { change: 100, games: 1, values: [10000, 10100] });
  assert.equal(trend(11301), undefined);
  assert.equal(trend(11300, [history.at(-1)]), undefined);
  assert.equal(trend(11300, [{ rating: 0 }, history.at(-1)]), undefined);
  assert.equal(trend(null), undefined);
  assert.equal(trend(10000, [{ rating: 10000 }, { rating: 10000 }]).change, 0);
});
