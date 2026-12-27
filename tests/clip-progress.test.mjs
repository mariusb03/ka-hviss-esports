import assert from "node:assert/strict";
import test from "node:test";
import { movieSeconds } from "../scripts/clip-runtimes.ts";
import {
  resumePoint,
  saveProgress,
  playbackRate,
  rememberRate,
} from "../src/features/highlights/clip-progress.ts";

test("read faststart movie timing without estimating from replay events", () => {
  const header = Buffer.alloc(128);
  header.writeUInt32BE(32, 0);
  header.write("ftyp", 4);
  header.write("moov", 36);
  header.write("mvhd", 44);
  header.writeUInt32BE(1000, 60);
  header.writeUInt32BE(6250, 64);
  assert.equal(movieSeconds(header), 7);
  header[48] = 1;
  header.writeUInt32BE(1000, 68);
  header.writeBigUInt64BE(22000n, 72);
  assert.equal(movieSeconds(header), 22);
  assert.equal(movieSeconds(header.subarray(0, 60)), undefined);
  header.writeUInt32BE(0, 68);
  assert.equal(movieSeconds(header), undefined);
  header.writeUInt32BE(0xffffffff, 0);
  assert.equal(movieSeconds(header), undefined);
});

test("resume skips completed, stale and corrupt positions and tolerates blocked storage", () => {
  const data = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => data.get(key), setItem: (key, val) => data.set(key, val) },
  });
  try {
    rememberRate(1.5);
    rememberRate(99);
    assert.equal(playbackRate(), 1.5);
    saveProgress("a", 3.25, 10);
    assert.equal(resumePoint("a", 10), 3.25);
    assert.equal(resumePoint("a", 4), 0);
    saveProgress("a", 10, 10, true);
    assert.equal(resumePoint("a", 12), 0);
    data.set("watch:b", "Infinity");
    assert.equal(resumePoint("b", 12), 0);
  } finally {
    delete globalThis.localStorage;
  }
  assert.equal(playbackRate(), 1);
  assert.equal(resumePoint("a", 12), 0);
});
