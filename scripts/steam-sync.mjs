import { execFileSync } from "node:child_process";
import { openAsBlob } from "node:fs";
import { access, mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { decodeMatchInfo } from "cs2parser/browser";
import { parseReplay } from "../src/replay/parse.ts";
import {
  canRecordHighlight,
  highlightClipKey,
  highlightEditorialVersion,
  highlightVideoPath,
  newReverseKinds,
  videoVersion,
} from "../src/replay/video-format.ts";
import { parseMatchShareCode } from "../src/replay/share-code.ts";
import { matchTeamGame, readMatchList, replayUrl, verifySharedDemo } from "./steam-matches.mjs";
import { recordingPlan, recordHighlights, runCsdm } from "./record-highlight.mjs";
import {
  preparePublisher,
  recorderPublishingMode,
  publishedReviews,
  stageClips,
  stageStats,
  stageReview,
  publishStaged,
  videoManifests,
  identifyMatch,
} from "./replay-publisher.mjs";
import { vercelProductionLookup } from "./publishing-vercel.mjs";
import { recorderAutoMergeSettings } from "./publishing-auto-merge.mjs";
import { discoverTeammateMatches } from "./steam-teammates.mjs";

const home = join(process.env.LOCALAPPDATA, "KaHvissReplaySync");
const site = "https://nupix.vercel.app";
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const recorderFile = join(home, "recorder-status.json");
const requestFile = join(home, "recorder-request.json");
const productionRevision =
  process.env.KA_HVISS_PUBLISH_MODE === "pull-request" ? vercelProductionLookup(process.env) : undefined;
// Capture and Steam helpers also inherit process.env through their own subprocess runners.
delete process.env.KA_HVISS_VERCEL_TOKEN;
const commandEnv = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GH_PROMPT_DISABLED: "1" };
const run = (command, args, options = {}) =>
  execFileSync(command, args, {
    windowsHide: true,
    timeout: 120_000,
    encoding: "utf8",
    env: commandEnv,
    ...options,
  });
const exists = (path) =>
  access(path).then(
    () => true,
    () => false,
  );
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
let status = {};
class WaitForSteam extends Error {}
const queuedMessage = "Recording is queued. Leave Steam open and close CS2 to start.";

async function progress(phase, changes = {}) {
  status = { ...status, ...changes, phase, updatedAt: new Date() };
  await writeFile(`${recorderFile}.tmp`, JSON.stringify(status));
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(`${recorderFile}.tmp`, recorderFile);
      return;
    } catch (error) {
      if (attempt >= 3 || !["EACCES", "EPERM", "EBUSY"].includes(error.code)) throw error;
      await delay(100);
    }
  }
}

function publishedBatch(game, clips, version) {
  return {
    ...identifyMatch(game),
    count: clips.length,
    key: highlightClipKey(clips[0]),
    asset: `/${highlightVideoPath(game.id, clips[0], version)}`,
  };
}

async function confirmClips(batch, attempts = 1) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(new URL(batch.asset, site), {
        method: "HEAD",
        signal: AbortSignal.timeout(4_000),
      });
      if (response.ok && response.headers.get("content-type")?.startsWith("video/mp4")) {
        await progress("done", {
          latest: batch,
          pending: null,
          message: `${batch.count} clips are ready to watch.`,
        });
        return true;
      }
    } catch {
      /* The next check can observe a finished deploy. */
    }
    if (attempt + 1 < attempts) await delay(8_000);
  }
  return false;
}

async function takeRequestedMatch() {
  const claimed = `${requestFile}.${process.pid}.claimed`;
  try {
    await rename(requestFile, claimed);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  try {
    const { matchId, shareCode } = await readJson(claimed);
    if (matchId !== null && (typeof matchId !== "string" || !idPattern.test(matchId))) {
      throw new Error("The requested match ID is invalid.");
    }
    const code = typeof shareCode === "string" ? parseMatchShareCode(shareCode) : undefined;
    if (shareCode != null && (!matchId || code !== shareCode))
      throw new Error("The requested CS2 share code is invalid.");
    return { matchId: matchId?.toLowerCase() ?? null, shareCode: code };
  } finally {
    await rm(claimed, { force: true });
  }
}

function steamIdle() {
  const running = run("tasklist", ["/FO", "CSV", "/NH"]);
  return !/^"cs2\.exe"/im.test(running) && /^"steam\.exe"/im.test(running);
}

async function loadTeamFeed(requested) {
  const path = requested ? `?match=${requested}` : "?limit=18";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${site}/api/matches${path}`, { signal: AbortSignal.timeout(25_000) });
      if (requested && response.status === 404) return [];
      if (response.ok) {
        const games = await response.json();
        if (requested && games.id === requested && Array.isArray(games.stats)) return [games];
        if (Array.isArray(games) && games.length > 0) return games;
      }
    } catch (error) {
      console.warn(`Could not read the team feed: ${error.message}`);
    }
    if (attempt < 2) await delay(30_000);
  }
  throw new Error("Team feed returned no matches to check. The next run will retry.");
}

async function sync(temp, request, paused, mode, prepared) {
  const requested = request?.matchId;
  const shareCode = request?.shareCode;
  const pullRequest = mode === "pull-request";
  const publisher = prepared ?? (await preparePublisher(home, run, exists));
  const { work } = publisher;
  if (paused) throw new WaitForSteam();
  const isPending = !pullRequest && status.pending && !(await confirmClips(status.pending));
  await progress("checking", { message: "Checking recent Nupix matches and Steam demos." });
  const recent = await loadTeamFeed(requested);
  const feed = requested ? recent.filter((game) => game.id === requested) : recent;
  if (!feed.length) throw new Error("This match is no longer in the Nupix match list.");
  if (requested && !feed[0].data_source.startsWith("matchmaking")) {
    throw new Error("The recorder supports Valve matchmaking demos.");
  }
  if (requested && !shareCode && !canRecordHighlight(feed[0].finished_at)) {
    throw new Error("Highlight recording starts with matches played on 12 December 2026 in Oslo.");
  }
  if (requested)
    await progress("checking", { match: identifyMatch(feed[0]), message: "Looking for this match’s demo." });
  const { published, statsPublished } = await publishedReviews(publisher);
  const captureFile = join(home, "capture", "settings.json");
  const capture = (await exists(captureFile)) ? JSON.parse(await readFile(captureFile, "utf8")) : undefined;
  const idle = steamIdle();
  const wanted = new Map();
  const cooldownFile = join(home, "capture", "retry.json");
  const cooldown = capture && (await exists(cooldownFile)) ? JSON.parse(await readFile(cooldownFile, "utf8")) : {};
  if (request && !idle) throw new WaitForSteam();
  if (request && !capture) throw new Error("First-person capture is unavailable on this PC.");
  if (capture && idle) {
    for (const game of feed) {
      if (
        (!shareCode && !canRecordHighlight(game.finished_at)) ||
        !idPattern.test(game.id) ||
        !game.data_source.startsWith("matchmaking")
      )
        continue;
      if (
        !requested &&
        (!(Date.parse(game.finished_at) >= Date.now() - 7 * 86400_000) || cooldown[game.id] > Date.now())
      )
        continue;
      const metadata = join(work, videoManifests, `${game.id}.json`);
      const stored = (await exists(metadata)) ? await readJson(metadata) : undefined;
      const manifest = stored?.version === 2 || stored?.version === videoVersion ? stored : undefined;
      const haveFiles = async (clips, version) =>
        Array.isArray(clips) &&
        (
          await Promise.all(
            clips.map((clip) => exists(join(work, "public", highlightVideoPath(game.id, clip, version)))),
          )
        ).every(Boolean);
      const positive = !(await haveFiles(manifest?.clips, manifest?.version));
      const reverse = !(await haveFiles(manifest?.reverseClips, videoVersion));
      const reverseKinds = reverse ? undefined : newReverseKinds(manifest.reverseScanVersion);
      const editorial = manifest?.editorialVersion !== highlightEditorialVersion;
      if (positive || reverse || reverseKinds?.length || editorial) {
        wanted.set(game.id, { manifest, positive, reverse, reverseKinds, editorial });
      } else if (!pullRequest && requested && (manifest.clips.length || manifest.reverseClips.length)) {
        const batch = manifest.clips.length
          ? publishedBatch(game, manifest.clips, manifest.version)
          : publishedBatch(game, manifest.reverseClips, videoVersion);
        if (!(await confirmClips(batch))) {
          await progress("deploying", {
            pending: batch,
            message: "Waiting for this match’s clips to appear on Nupix.",
          });
        }
      }
    }
  }
  async function teammateMatches(targetFeed) {
    if (shareCode || !idle) return [];
    const boiler = join(home, "boiler-1.7.0", "bin");
    const list = join(temp, "team-match.info");
    try {
      return await discoverTeammateMatches(home, {
        feed: targetFeed,
        isIdle: steamIdle,
        async getMatchInfo(numbers) {
          await rm(list, { force: true });
          run(join(boiler, "boiler-writter.exe"), [list, ...numbers], { cwd: boiler, timeout: 90_000 });
          const matches = readMatchList(await readFile(list));
          if (matches.length === 1) return matches[0];
        },
      });
    } catch {
      console.warn("Teammate Steam history is unavailable. Check the local Steam setup status.");
      return [];
    }
  }
  if (!wanted.size && feed.every((game) => published.has(game.id) && statsPublished.has(game.id))) {
    await teammateMatches([]);
    if (isPending && status.phase === "checking") {
      await progress("deploying", { message: "Waiting for Nupix to publish the previous upload." });
    }
    return requested ? "This match has already been checked." : "All available recent replays already synced.";
  }

  const entries = [];
  const errors = [];
  if (shareCode) {
    if (!steamIdle()) throw new WaitForSteam();
    await progress("downloading", {
      match: identifyMatch(feed[0]),
      message: "Downloading the demo from the CS2 share code.",
    });
    const folder = join(temp, "shared-demo");
    await mkdir(folder);
    try {
      runCsdm(run, capture.csdm, ["dl-valve", shareCode, "--output", folder, "--quiet"], 600_000);
    } catch {
      if (!steamIdle()) throw new WaitForSteam();
      throw new Error(
        "Couldn’t download this CS2 demo. Check the share code and whether the Valve replay link is still available.",
      );
    }
    if (!steamIdle()) throw new WaitForSteam();
    entries.push(await verifySharedDemo(folder, feed[0]));
  } else {
    const local =
      process.env.KA_HVISS_REPLAYS ??
      join(
        process.env["ProgramFiles(x86)"],
        "Steam",
        "steamapps",
        "common",
        "Counter-Strike Global Offensive",
        "game",
        "csgo",
        "replays",
      );
    if (await exists(local)) {
      for (const file of await readdir(local)) {
        if (!file.endsWith(".dem.info") || !(await exists(join(local, file.slice(0, -5))))) continue;
        try {
          entries.push({
            info: decodeMatchInfo(await readFile(join(local, file))),
            file: join(local, file.slice(0, -5)),
          });
        } catch {
          console.warn("Skipped an unreadable local demo info file.");
        }
      }
    }
    if (idle && steamIdle()) {
      const boiler = join(home, "boiler-1.7.0", "bin");
      const list = join(temp, "matches.info");
      try {
        run(join(boiler, "boiler-writter.exe"), [list], { cwd: boiler, timeout: 90_000 });
        entries.push(...readMatchList(await readFile(list)).map((info) => ({ info })));
      } catch (error) {
        const reason =
          error.code === "ETIMEDOUT" ? "timeout" : (error.code ?? error.status ?? "unreadable response");
        errors.push(`Steam match list unavailable (helper status ${reason}).`);
      }
    }
    const available = new Set(
      entries
        .filter((entry) => entry.file || replayUrl(entry.info))
        .map((entry) => matchTeamGame(entry.info, feed)?.id),
    );
    const missing = feed.filter(
      (game) =>
        !available.has(game.id) &&
        (!published.has(game.id) || !statsPublished.has(game.id) || wanted.has(game.id)),
    );
    entries.push(...(await teammateMatches(missing)));
  }
  let count = 0;
  let captured = 0;
  let attempted = false;
  let publication;
  let noClips = false;
  const matched = entries
    .flatMap((entry) => {
      const game = matchTeamGame(entry.info, feed);
      return game ? [{ entry, game }] : [];
    })
    .sort((a, b) => Date.parse(b.game.finished_at) - Date.parse(a.game.finished_at));
  for (const { entry, game } of matched) {
    const needReview = !published.has(game.id);
    const needClip = !attempted && wanted.has(game.id) && steamIdle();
    const needStats = !statsPublished.has(game.id) && (needReview || needClip || requested || entry.file);
    if (!needReview && !needClip && !needStats) continue;
    const demo = entry.file ?? join(temp, "match.dem");
    try {
      if (needClip)
        await progress("preparing", {
          match: identifyMatch(game),
          message: "Getting the demo and selecting plays.",
        });
      if (!entry.file) {
        const url = replayUrl(entry.info);
        if (!url) continue;
        // Stream Valve's bzip2 archive directly to a temporary file.
        run("python", [resolve(import.meta.dirname, "unpack-demo.py"), url.href, demo], { timeout: 600_000 });
      }
      const selections = wanted.get(game.id);
      const existing = selections?.manifest;
      const aliases = new Map(game.stats.map((player) => [player.steam64_id, player.name]));
      const previousClips =
        selections?.positive && existing?.version === 2 ? existing.clips : existing?.previousClips;
      const reserved = [
        ...(previousClips ?? []),
        ...(selections?.positive ? [] : (existing?.clips ?? [])),
        ...(selections?.reverse ? [] : (existing?.reverseClips ?? [])),
      ];
      const plan = needClip
        ? await recordingPlan(demo, game.map_name, {
            ...selections,
            reverse: selections.reverse || Boolean(selections.reverseKinds?.length),
            reserved,
            aliases,
            existingClips: existing?.clips,
          })
        : undefined;
      const review = plan?.review ?? (await parseReplay(await openAsBlob(demo), () => {}, undefined, aliases));
      if (review.map !== game.map_name) throw new Error("map mismatch");
      if (needClip) {
        attempted = true;
        try {
          let rendered = [];
          if (plan.clips.length) {
            await progress("preparing", { message: `Preparing ${plan.clips.length} first-person clips.` });
            rendered = await recordHighlights({
              demo,
              plan,
              settings: capture,
              temp,
              run,
              steamIdle,
              progress: (phase, complete, total) =>
                progress(phase, {
                  message:
                    phase === "recording"
                      ? `${complete} of ${total} camera segments captured.`
                      : `${complete} of ${total} clips edited.`,
                }),
            });
          }
          const newClips = await stageClips(publisher, game, rendered, {
            selections,
            previousClips,
            revisedClips: plan.revisedClips,
          });
          captured += newClips.length;
          delete cooldown[game.id];
          if (newClips.length) publication = publishedBatch(game, newClips, videoVersion);
          else noClips = true;
        } catch (err) {
          if (request && !steamIdle()) throw new WaitForSteam();
          cooldown[game.id] = Date.now() + 4 * 3600_000;
          const reason = [err.stderr?.trim(), err.stdout?.trim(), err.message].find(Boolean);
          errors.push(`${game.id} video: ${reason.split(/\r?\n/).at(-1).slice(0, 300)}`);
        }
      }
      if (!needReview) {
        if (needStats) {
          await stageStats(publisher, game.id, review.matchStats);
          statsPublished.add(game.id);
        }
        continue;
      }
      await stageReview(publisher, game.id, review);
      published.add(game.id);
      statsPublished.add(game.id);
      count++;
    } catch (err) {
      if (err instanceof WaitForSteam) throw err;
      if (needClip) cooldown[game.id] = Date.now() + 4 * 3600_000;
      errors.push(`${game.id}: ${err.message.split("\n")[0]}`);
    } finally {
      if (!entry.file) await rm(demo, { force: true });
    }
  }
  if (capture && wanted.size) {
    await writeFile(
      `${cooldownFile}.tmp`,
      JSON.stringify(Object.fromEntries(Object.entries(cooldown).filter(([, expires]) => expires > Date.now()))),
    );
    await rename(`${cooldownFile}.tmp`, cooldownFile);
  }
  if (await publishStaged(publisher, publication, progress)) {
    if (publication && !pullRequest) {
      await progress("deploying", { message: "Upload finished. Waiting for Nupix to publish the clips." });
      await confirmClips(publication, 8);
    }
  }
  if (!publication && isPending && status.pending && status.phase === "checking") {
    await progress("deploying", { message: "Waiting for Nupix to publish the previous upload." });
  }
  if (errors.length) throw new Error(errors.join("; "));
  if (request && wanted.size && !attempted && !steamIdle()) throw new WaitForSteam();
  if (requested && wanted.size && !attempted)
    throw new Error("Steam did not return a downloadable demo for this match.");
  if (pullRequest) return "Recorder check finished. No generated changes were submitted.";
  if (noClips)
    return count
      ? "Replay submitted to Nupix. No new qualifying highlights were found."
      : "No new qualifying plays were found in this match.";
  return `Published ${count} reviews and ${captured} first-person highlights. ${idle ? "Steam match list checked." : "Steam sync deferred until Steam is open and CS2 is closed."}`;
}

const temp = await mkdtemp(join(tmpdir(), "ka-hviss-demo-"));
const statusFile = join(home, "last-sync.json");
let request;
try {
  try {
    status = await readJson(recorderFile);
  } catch {
    /* First run. */
  }
  const mode = recorderPublishingMode(process.env.KA_HVISS_PUBLISH_MODE);
  const autoMerge = recorderAutoMergeSettings(process.env);
  let prepared;
  if (mode === "pull-request") {
    await progress("checking", {
      match: null,
      requested: null,
      publication: null,
      pending: null,
      message: "Checking recorder publication before claiming queued work.",
    });
    prepared = await preparePublisher(home, run, exists, {
      mode,
      productionRevision,
      autoMerge,
      onPublication: (publication) =>
        progress(publication.state, {
          publication,
          message: publication.message,
          pending: null,
          deployments: publication.deployments ?? status.deployments,
        }),
    });
  }
  let result = "Recorder publishing is paused for review.";
  if (!prepared?.paused) {
    const paused = (await exists(requestFile)) && !steamIdle();
    if (!paused) request = await takeRequestedMatch();
    await progress("checking", {
      match: null,
      requested: request?.matchId ?? null,
      message: "Checking Nupix and Steam for demos.",
    });
    result = await sync(temp, request, paused, mode, prepared);
  }
  const publication = mode === "pull-request" ? status.publication : undefined;
  const message = publication?.message ?? result;
  if (publication) await progress(publication.state, { message });
  else if (!["done", "deploying"].includes(status.phase)) await progress("done", { message });
  console.log(message);
  await writeFile(statusFile, JSON.stringify({ at: new Date(), ok: true, message }));
} catch (error) {
  if (error instanceof WaitForSteam) {
    if (request) {
      try {
        await writeFile(requestFile, JSON.stringify(request), { flag: "wx" });
      } catch (writeError) {
        if (writeError.code !== "EEXIST") throw writeError;
      }
    }
    await progress("waiting", { match: null, message: queuedMessage });
    await writeFile(statusFile, JSON.stringify({ at: new Date(), ok: true, message: queuedMessage }));
  } else {
    const message = error.message.split("\n")[0];
    console.error(message);
    if (process.env.KA_HVISS_PUBLISH_MODE === "pull-request") await progress("recovery-required", { message });
    else if (!["done", "deploying"].includes(status.phase)) await progress("error", { message });
    await writeFile(statusFile, JSON.stringify({ at: new Date(), ok: false, message }));
    process.exitCode = 1;
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
