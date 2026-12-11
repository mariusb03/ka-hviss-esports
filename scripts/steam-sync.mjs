import { execFileSync } from "node:child_process";
import { openAsBlob } from "node:fs";
import { access, copyFile, mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { decodeMatchInfo } from "cs2parser/browser";
import { parseReplay } from "../src/replay/parse.ts";
import { motionVersion } from "../src/replay/review.ts";
import { highlightPosterPath, highlightVideoPath, videoVersion } from "../src/replay/video-format.ts";
import { matchTeamGame, readMatchList, replayUrl } from "./steam-matches.mjs";
import { recordingPlan, recordHighlights } from "./record-highlight.mjs";

const home = join(process.env.LOCALAPPDATA, "KaHvissReplaySync");
const repository = "https://github.com/mariusb03/ka-hviss-esports.git";
const target = join("src", "replay", "published");
const motionTarget = join("public", "replay-data");
const videoManifests = join("src", "replay", "video");
const videoTarget = join("public", "highlight-videos");
const run = (command, args, options = {}) => execFileSync(command, args, {
  windowsHide: true, timeout: 120_000, encoding: "utf8",
  env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" }, ...options,
});
const exists = path => access(path).then(() => true, () => false);

function steamIdle() {
  const running = run("tasklist", ["/FO", "CSV", "/NH"]);
  return !/^"cs2\.exe"/im.test(running) && /^"steam\.exe"/im.test(running);
}

async function loadTeamFeed() {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch("https://ka-hviss-esports.vercel.app/api/matches", { signal: AbortSignal.timeout(25_000) });
      if (response.ok) {
        const games = await response.json();
        if (Array.isArray(games) && games.length > 0) return games;
      }
    } catch (error) {
      console.warn(`Could not read the team feed: ${error.message}`);
    }
    if (attempt < 2) await delay(30_000);
  }
  throw new Error("Team feed returned no matches to check. The next run will retry.");
}

async function sync(temp) {
  const work = join(home, "publisher");
  if (!await exists(join(work, ".git"))) {
    run("git", ["clone", "--single-branch", "--branch", "main", "--depth", "1", repository, work]);
  }
  const git = (...args) => run("git", args, { cwd: work });
  if (git("remote", "get-url", "origin").trim() !== repository || git("branch", "--show-current").trim() !== "main")
    throw new Error("Unexpected publisher checkout.");
  git("pull", "--rebase", "--autostash", "origin", "main");
  // Retry a previous local commit if the network failed during publication.
  if (git("rev-list", "origin/main..HEAD").trim()) git("push", "origin", "main");
  const feed = await loadTeamFeed();
  const directory = join(work, target);
  await mkdir(directory, { recursive: true });
  const known = git("ls-tree", "-r", "--name-only", "HEAD", "--", target)
    .trim().split("\n").filter(f => f.endsWith(".json")).map(f => basename(f, ".json"));
  const published = new Set();
  for (const id of known) {
    const review = JSON.parse(await readFile(join(directory, id + ".json"), "utf8"));
    if (review.motionVersion === motionVersion) published.add(id);
  }
  const captureFile = join(home, "capture", "settings.json");
  const capture = await exists(captureFile) ? JSON.parse(await readFile(captureFile, "utf8")) : undefined;
  const idle = steamIdle();
  const wanted = new Set();
  const cooldownFile = join(home, "capture", "retry.json");
  const cooldown = capture && await exists(cooldownFile)
    ? JSON.parse(await readFile(cooldownFile, "utf8")) : {};
  if (capture && idle) {
    for (const game of feed) {
      if (!/^[a-f0-9-]{36}$/i.test(game.id) || !game.data_source.startsWith("matchmaking")) continue;
      if (!(Date.parse(game.finished_at) >= Date.now() - 7 * 86400_000) || cooldown[game.id] > Date.now()) continue;
      const metadata = join(work, videoManifests, `${game.id}.json`);
      const manifest = await exists(metadata) ? JSON.parse(await readFile(metadata, "utf8")) : undefined;
      if (manifest?.version !== videoVersion || !manifest.clips?.length) {
        wanted.add(game.id);
        continue;
      }
      const present = await Promise.all(manifest.clips.map(clip =>
        exists(join(work, "public", highlightVideoPath(game.id, clip.round)))));
      if (!present.every(Boolean)) wanted.add(game.id);
    }
  }
  if (!wanted.size && feed.every(game => published.has(game.id))) return "All available recent replays already synced.";

  const entries = [];
  const errors = [];
  const local = process.env.KA_HVISS_REPLAYS ?? join(process.env["ProgramFiles(x86)"], "Steam", "steamapps", "common",
    "Counter-Strike Global Offensive", "game", "csgo", "replays");
  if (await exists(local)) {
    for (const file of await readdir(local)) {
      if (!file.endsWith(".dem.info") || !await exists(join(local, file.slice(0,-5)))) continue;
      try { entries.push({ info: decodeMatchInfo(await readFile(join(local,file))), file: join(local,file.slice(0,-5)) }); }
      catch { console.warn("Skipped an unreadable local demo info file."); }
    }
  }
  if (idle && steamIdle()) {
    const boiler = join(home, "boiler-1.7.0", "bin");
    const list = join(temp,"matches.info");
    try {
      run(join(boiler,"boiler-writter.exe"), [list], { cwd: boiler, timeout: 90_000 });
      entries.push(...readMatchList(await readFile(list)).map(info => ({ info })));
    } catch (error) {
      const reason = error.code === "ETIMEDOUT" ? "timeout" : error.code ?? error.status ?? "unreadable response";
      errors.push(`Steam match list unavailable (helper status ${reason}).`);
    }
  }
  let count = 0;
  let captured = 0;
  let attempted = false;
  const matched = entries.flatMap(entry => {
    const game = matchTeamGame(entry.info, feed);
    return game ? [{ entry, game }] : [];
  }).sort((a, b) => Date.parse(b.game.finished_at) - Date.parse(a.game.finished_at));
  for (const { entry, game } of matched) {
    const needReview = !published.has(game.id);
    const needClip = !attempted && wanted.has(game.id) && steamIdle();
    if (!needReview && !needClip) continue;
    const demo = entry.file ?? join(temp, "match.dem");
    try {
      if (!entry.file) {
        const url = replayUrl(entry.info);
        if (!url) continue;
        // Stream Valve's bzip2 archive directly to a temporary file.
        run("python", [resolve(import.meta.dirname, "unpack-demo.py"), url.href, demo], { timeout: 600_000 });
      }
      const plan = needClip ? await recordingPlan(demo, game.map_name) : undefined;
      const review = plan?.review ?? await parseReplay(await openAsBlob(demo), () => {});
      if (review.map !== game.map_name) throw new Error("map mismatch");
      if (needClip) {
        attempted = true;
        try {
          const rendered = plan.clips.length && await recordHighlights({ demo, plan, settings: capture, temp, run, steamIdle });
          if (rendered) {
            const manifest = join(videoManifests, `${game.id}.json`);
            await mkdir(join(work, videoManifests), { recursive: true });
            const assets = [];
            for (const { clip, output, poster } of rendered) {
              const video = join("public", highlightVideoPath(game.id, clip.round));
              const image = join("public", highlightPosterPath(game.id, clip.round));
              await mkdir(join(work, dirname(video)), { recursive: true });
              await copyFile(output, join(work, `${video}.tmp`));
              await rename(join(work, `${video}.tmp`), join(work, video));
              await copyFile(poster, join(work, `${image}.tmp`));
              await rename(join(work, `${image}.tmp`), join(work, image));
              assets.push(video, image);
            }
            const metadata = {
              version: videoVersion,
              map: game.map_name,
              finishedAt: game.finished_at,
              clips: rendered.map(({ clip }) => ({ ...clip, poster: true })),
            };
            await writeFile(join(work, `${manifest}.tmp`), JSON.stringify(metadata) + "\n");
            await rename(join(work, `${manifest}.tmp`), join(work, manifest));
            git("add", "--", manifest, ...assets);
            captured += rendered.length;
          } else if (!plan.clips.length) {
            cooldown[game.id] = Date.now() + 7 * 86400_000;
          }
        } catch (err) {
          cooldown[game.id] = Date.now() + 4 * 3600_000;
          const reason = [err.stderr?.trim(), err.stdout?.trim(), err.message].find(Boolean);
          errors.push(`${game.id} video: ${reason.split(/\r?\n/).at(-1).slice(0, 300)}`);
        }
      }
      if (!needReview) continue;
      const identities = new Map();
      for (const round of review.rounds) for (const duel of round.duels) for (const p of [duel.attacker, duel.victim]) {
        if (!identities.has(p.id)) identities.set(p.id, String(identities.size + 1));
        p.id = identities.get(p.id);
      }
      const motionDir = join(motionTarget, game.id, `v${motionVersion}`);
      await mkdir(join(work, motionDir), { recursive: true });
      for (const round of review.rounds) {
        if (!round.motion?.frames.some(frame => frame.length > 1)) {
          delete round.motion;
          continue;
        }
        const motionPath = join(work, motionDir, round.number + ".json");
        await writeFile(motionPath + ".tmp", JSON.stringify(round.motion) + "\n");
        await rename(motionPath + ".tmp", motionPath);
        round.hasMotion = true;
        delete round.motion;
      }
      if (!review.rounds.some(round => round.hasMotion)) throw new Error("No player movement found.");
      const path = join(target, game.id + ".json");
      await writeFile(join(work,path + ".tmp"), JSON.stringify(review) + "\n");
      await rename(join(work,path + ".tmp"), join(work,path));
      git("add","--",path,motionDir);
      published.add(game.id);
      count++;
    } catch (err) {
      if (needClip) cooldown[game.id] = Date.now() + 4 * 3600_000;
      errors.push(`${game.id}: ${err.message.split("\n")[0]}`);
    }
    finally { if (!entry.file) await rm(demo,{ force:true }); }
  }
  if (capture && wanted.size) {
    await writeFile(`${cooldownFile}.tmp`, JSON.stringify(Object.fromEntries(Object.entries(cooldown)
      .filter(([, expires]) => expires > Date.now()))));
    await rename(`${cooldownFile}.tmp`, cooldownFile);
  }
  const publishPaths = [target, motionTarget, videoManifests, videoTarget];
  if (git("diff", "--cached", "--name-only", "--", ...publishPaths).trim()) {
    const staged = git("diff", "--cached", "--name-only", "-z", "--", ...publishPaths).split("\0").filter(Boolean);
    git("commit", "-m", "Publish synced Nupix replays and highlights", "--", ...staged);
    git("push","origin","main");
  }
  if (errors.length) throw new Error(errors.join("; "));
  return `Published ${count} reviews and ${captured} first-person highlights. ${idle ? "Steam match list checked." : "Steam sync deferred until Steam is open and CS2 is closed."}`;
}

const temp = await mkdtemp(join(tmpdir(),"ka-hviss-demo-"));
const statusFile = join(home, "last-sync.json");
try {
  const message = await sync(temp);
  console.log(message);
  await writeFile(statusFile, JSON.stringify({ at: new Date(), ok: true, message }));
} catch (error) {
  const message = error.message.split("\n")[0];
  console.error(message);
  await writeFile(statusFile, JSON.stringify({ at: new Date(), ok: false, message }));
  process.exitCode = 1;
}
finally { await rm(temp,{ recursive:true, force:true }); }
