import test from "node:test";
import assert from "node:assert/strict";
import { allVideosForMatch, videosForMatch, orderedHighlights } from "../src/replay/video-library.ts";
import { isArchived } from "../src/replay/archive-visibility.ts";
import { dashboardClips } from "../scripts/dashboard-archive-plugin.ts";
const id = "93daa733-c6c3-4ded-b302-ae76d4909e2c";
const clip = { round: 14, momentMs: 15359, name: "Toonga", kills: 2 };
const manifest = {
  version: 2,
  finishedAt: "2026-12-10T11:30:52.000Z",
  map: "de_nuke",
  clips: [clip, { ...clip, round: 13, momentMs: 11141, kills: 3 }],
};
test("archived media is addressable but absent from the home digest, library and match", () => {
  assert.equal(allVideosForMatch(id, manifest).length, 2);
  assert.deepEqual(
    videosForMatch(id, manifest).map((c) => c.round),
    [13],
  );
  assert.deepEqual(
    orderedHighlights([[id, manifest]]).map((c) => c.round),
    [13],
  );
  assert.equal(dashboardClips([[id, manifest]]).highlights.count, 1);
});
test("archive decisions match the entire clip identity", () => {
  assert.equal(isArchived(id, clip), true);
  assert.equal(isArchived("another-match", clip), false);
  assert.equal(isArchived(id, { ...clip, sequence: 1 }), false);
  assert.equal(isArchived(id, { ...clip, momentMs: 15360 }), false);
});
