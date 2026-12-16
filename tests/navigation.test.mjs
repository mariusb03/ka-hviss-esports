import assert from "node:assert/strict";
import test from "node:test";
import { parseRoute } from "../src/routes.ts";
import { visibleRatings, ratingGraph, nearestPoint } from "../src/data/rating-chart.ts";
import { filterClips } from "../src/replay/clip-filters.ts";
import { players } from "../src/data/players.ts";

const id = "6c9e5f8d-c9c8-4da8-94ec-ddff8cc2173c";
test("shared review links keep timestamps, notes, player selection and reverse highlights", () => {
  const route = parseRoute("review-" + id + "/rounds/12?at=69984&note=a%20b");
  assert.equal(route.props.round, 12);
  assert.equal(route.props.startMs, 69984);
  assert.equal(route.props.sharedNote, "a b");
  assert.equal(parseRoute("review-" + id + "/highlights/reverse?round=2").props.reverse, true);
  assert.equal(parseRoute("review-" + id + "/stats?player=123").props.player, "123");
  assert.equal(parseRoute("review-" + id + "/rounds/1?at=-1").props.startMs, undefined);
  assert.equal(parseRoute("review-fake/rounds/1").page, "matches");
  assert.deepEqual(parseRoute("highlights/" + id + "/12-69984-2").clip, { id, key: "12-69984-2" });
  assert.equal(parseRoute("highlights/old").clip, null);
  assert.equal(parseRoute("replays").page, "highlights");
});
test("roster comparisons always select two distinct players and invitations preserve the key", () => {
  const first = players[0].steamId;
  const route = parseRoute("compare/" + first + "/" + first);
  assert.equal(route.left.steamId, first);
  assert.notEqual(route.right.steamId, first);
  assert.equal(parseRoute("steam-setup?key=a%2Bb").invite, "a+b");
  assert.equal(parseRoute("playbook?view=notes&share=xyz").page, "matches");
});
test("one visible rating has one centered tick and retains its prior change", () => {
  const data = [
    {
      ...players[0],
      history: [
        { id: "1", date: "2026-11-01", rating: 1000 },
        { id: "2", date: "2026-12-12", rating: 1500 },
      ],
    },
  ];
  const visible = visibleRatings(data, "7D", "ALL", Date.parse("2026-12-13"));
  const graph = ratingGraph(data, visible, 300, false);
  assert.equal(graph.xTicks.length, 1);
  const point = graph.interactionPoints[0];
  assert.equal(point.x, 150);
  assert.equal(point.change, 500);
  assert.equal(nearestPoint(graph.interactionPoints, point.x + 10, point.y), point);
  assert.equal(nearestPoint(graph.interactionPoints, point.x + 40, point.y), null);
  assert.equal(ratingGraph(data, [], 300, false), null);
});
test("clip gallery scopes best plays, reverse clips and selected player without mutating the library", () => {
  const library = ["one-tap", "ace", "whiff"].map((kind, index) => ({
    kind,
    matchId: id,
    map: "de_nuke",
    round: index + 1,
    src: kind,
    player: "A",
    kills: index + 1,
  }));
  const scope = { mode: "highlights", order: "best", match: id, map: "de_nuke", player: "A", selected: "one-tap" };
  const best = filterClips(library, scope);
  assert.equal(best.activeIndex, 1);
  assert.deepEqual(
    best.clips.map((c) => c.kind),
    ["ace", "one-tap"],
  );
  assert.equal(filterClips(library, { ...scope, mode: "reverse" }).active.kind, "whiff");
  assert.equal(filterClips(library, { ...scope, kind: "ace", round: 1 }).clips.length, 0);
  assert.equal(library[0].kind, "one-tap");
});
