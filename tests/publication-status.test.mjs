import test from "node:test";
import assert from "node:assert/strict";
import { publicationStatus } from "../src/replay/publication-status.ts";

const base = { replay: false, count: 0, scanned: false, mode: "matchmaking", finishedAt: "2026-12-16T00:00:00Z" };
test("missing publications never imply a queued recorder job", () => {
  const status = publicationStatus(base);
  assert.equal(status.canRequest, true);
  assert.equal(status.replayLabel, "No published demo");
  assert.equal(publicationStatus({ ...base, replay: true }).clipLabel, "No published scan");
  assert.equal(publicationStatus({ ...base, scanned: true }).replayLabel, "Scanned without replay");
  assert.equal(publicationStatus({ ...base, scanned: true }).clipLabel, "Scanned · no clips currently listed");
});
test("history and unsupported sources cannot launch automatic recording", () => {
  for (const change of [
    { mode: "faceit" },
    { mode: undefined },
    { finishedAt: "invalid" },
    { finishedAt: "2026-11-01T00:00:00Z" },
  ]) {
    assert.equal(publicationStatus({ ...base, ...change }).canRequest, false);
    const status = publicationStatus({ ...base, ...change, count: 2 });
    assert.equal(status.replayLabel, "Clips only");
    assert.equal(status.clipLabel, "2 clips ready");
  }
});
