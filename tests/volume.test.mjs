import { test } from "node:test";
import assert from "node:assert/strict";
import { rememberVolume, restoreVolume } from "../src/replay/volume.ts";
test("clip volume survives blocked storage, including zero and mute", () => {
  for (const prefs of [
    { muted: true, volume: 0.32 },
    { muted: false, volume: 0 },
    { muted: false, volume: 1 },
  ]) {
    const next = {};
    rememberVolume(prefs);
    restoreVolume(next);
    assert.deepEqual(next, prefs);
  }
});
