import { execFileSync } from "node:child_process";
import { openAsBlob } from "node:fs";
import { access, mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { decodeMatchInfo } from "cs2parser/browser";
import { parseReplay } from "../src/replay/parse.ts";
import { motionVersion } from "../src/replay/review.ts";
import { matchTeamGame, readMatchList, replayUrl } from "./steam-matches.mjs";

const home = join(process.env.LOCALAPPDATA, "KaHvissReplaySync");
const repository = "https://github.com/mariusb03/ka-hviss-esports.git";
const target = join("src", "replay", "published");
const motionTarget = join("public", "replay-data");
const run = (command, args, options = {}) => execFileSync(command, args, {
  windowsHide: true, timeout: 120_000, encoding: "utf8",
  env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" }, ...options,
});
const exists = path => access(path).then(() => true, () => false);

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
  if (feed.every(game => published.has(game.id))) return "All recent games already synced.";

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
  const running = run("tasklist", ["/FO","CSV","/NH"]);
  const idle = !/^"cs2\.exe"/im.test(running) && /^"steam\.exe"/im.test(running);
  if (idle) {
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
  for (const entry of entries) {
    const game = matchTeamGame(entry.info, feed);
    if (!game || published.has(game.id)) continue;
    const demo = entry.file ?? join(temp, "match.dem");
    try {
      if (!entry.file) {
        const url = replayUrl(entry.info);
        if (!url) continue;
        // Stream Valve's bzip2 archive directly to a temporary file.
        run("python", [resolve(import.meta.dirname, "unpack-demo.py"), url.href, demo], { timeout: 600_000 });
      }
      const review = await parseReplay(await openAsBlob(demo), () => {});
      if (review.map !== game.map_name) throw new Error("map mismatch");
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
    } catch (err) { errors.push(`${game.id}: ${err.message.split("\n")[0]}`); }
    finally { if (!entry.file) await rm(demo,{ force:true }); }
  }
  if (count || git("diff","--cached","--name-only","--",target).trim()) {
    git("commit","-m","Publish synced Ka Hviss 2D round reviews","--",target,motionTarget);
    git("push","origin","main");
  }
  if (errors.length) throw new Error(errors.join("; "));
  return `Published ${count} reviews. ${idle ? "Steam match list checked." : "Steam sync deferred until Steam is open and CS2 is closed."}`;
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
