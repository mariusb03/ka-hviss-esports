import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { claimRequest, finishRequest, nextRequest } from "../scripts/recorder-queue.mjs";
const id = (n) => "11111111-2222-3333-4444-" + String(n).padStart(12, "0");
async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), "nupix-fifo-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  return home;
}
test("legacy request precedes ten waiters and interruptions preserve the active request", async (t) => {
  const home = await fixture(t);
  for (let n = 10; n >= 1; n--)
    await writeFile(
      join(home, "recorder-request-" + String(n).padStart(19, "0") + "-" + "a".repeat(32) + ".json"),
      JSON.stringify({ matchId: id(n) }),
    );
  await writeFile(join(home, "recorder-request.json"), JSON.stringify({ matchId: null }));
  await writeFile(join(home, "recorder-request.json.tmp"), "partial");
  assert.equal((await claimRequest(home)).matchId, null);
  await finishRequest(home);
  for (let n = 1; n <= 10; n++) {
    assert.equal((await claimRequest(home)).matchId, id(n));
    assert.equal((await claimRequest(home)).matchId, id(n));
    await finishRequest(home);
  }
  assert.equal(await nextRequest(home), undefined);
  assert.equal(await readFile(join(home, "recorder-request.json.tmp"), "utf8"), "partial");
});
test("malformed pending input is retained without exposing private contents", async (t) => {
  const home = await fixture(t);
  await writeFile(join(home, "recorder-request.json"), "private payload");
  await assert.rejects(claimRequest(home), {
    message: "Cannot read queued recorder request. Check the local queue.",
  });
  assert.equal(await readFile(join(home, await nextRequest(home)), "utf8"), "private payload");
});
