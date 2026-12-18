import { readdir, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { parseMatchShareCode } from "../src/replay/share-code.ts";

const active = "recorder-request.active.json";
const legacy = "recorder-request.json";
const queued = /^recorder-request-\d{19}-[0-9a-f]{32}\.json$/;

// The scheduled task has IgnoreNew. Only its single worker can claim/finish jobs.
// A crash or Steam interruption leaves the active request ahead of all waiters.
export async function nextRequest(home) {
  const files = await readdir(home);
  if (files.includes(active)) return active;
  if (files.includes(legacy)) return legacy;
  return files.filter((name) => queued.test(name)).sort()[0];
}
export async function claimRequest(home) {
  const name = await nextRequest(home);
  if (!name) return;
  const path = join(home, active);
  if (name !== active) await rename(join(home, name), path);
  let job;
  try {
    job = JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new Error("Cannot read queued recorder request. Check the local queue.");
  }
  const { matchId, shareCode } = job ?? {};
  if (
    matchId !== null &&
    (typeof matchId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(matchId))
  )
    throw new Error("The requested match ID is invalid.");
  const code = typeof shareCode === "string" ? parseMatchShareCode(shareCode) : undefined;
  if (shareCode != null && (!matchId || code !== shareCode))
    throw new Error("The requested CS2 share code is invalid.");
  return { matchId: matchId?.toLowerCase() ?? null, shareCode: code };
}
export function finishRequest(home) {
  return rm(join(home, active));
}
