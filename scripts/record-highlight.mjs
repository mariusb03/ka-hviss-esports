import { openAsBlob } from "node:fs";
import { mkdir, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { findHighlights } from "../src/replay/highlights.ts";
import { parseReplay } from "../src/replay/parse.ts";
import { players } from "../src/data/players.ts";

const roster = new Set(players.map(player => player.steamId));
const maxBytes = 8 * 1024 * 1024;

export async function recordingPlan(demo, map) {
  const ticks = new Map();
  const review = await parseReplay(await openAsBlob(demo), () => {}, ticks);
  if (review.map !== map) throw new Error("map mismatch");
  const best = findHighlights(review.rounds, roster)[0];
  if (!best) return { review };
  const { attackerId, round, name, kills, momentMs, startMs, endMs } = best;
  // CS2 demo playback uses 64 ticks per second.
  const base = ticks.get(round);
  return {
    review,
    clip: { round, name, kills, momentMs },
    steamId: attackerId,
    startTick: base + Math.floor(startMs * 64 / 1000),
    endTick: base + Math.ceil(endMs * 64 / 1000),
  };
}

export async function recordHighlight({ demo, plan, settings, temp, run, steamIdle }) {
  if (!steamIdle()) return;
  const { csdm, ffmpeg } = settings;
  const cli = join(dirname(csdm), "resources", "app.asar", "cli.js");
  const csdmCommand = (args, timeout) => run(csdm, [cli, ...args], {
    timeout, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
  });
  csdmCommand(["analyze", demo, "--quiet"], 240_000);
  if (!steamIdle()) return;

  const captureDir = join(temp, "recording");
  await mkdir(captureDir);
  csdmCommand(["video", demo, String(plan.startTick), String(plan.endTick),
    "--focus-player", plan.steamId, "--output", captureDir,
    "--recording-system", "CS", "--encoder-software", "FFmpeg", "--ffmpeg-executable-path", ffmpeg,
    "--ffmpeg-video-container", "mp4", "--ffmpeg-video-codec", "libx264", "--recording-output", "video",
    "--width", "1280", "--height", "720", "--framerate", "30", "--close-game-after-recording",
    "--no-concatenate-sequences", "--true-view", "--no-show-x-ray", "--show-only-death-notices",
    "--no-player-voices", "--no-record-audio",
    "--cfg", "hud_saytext_time 0"], 900_000);

  const files = (await readdir(captureDir, { recursive: true, withFileTypes: true }))
    .filter(file => file.isFile() && file.name.endsWith(".mp4"));
  if (files.length !== 1) throw new Error("The recorder did not produce one MP4.");
  return encodeHighlight({ input: join(files[0].parentPath, files[0].name), output: join(temp, "highlight.mp4"),
    plan, ffmpeg, run });
}

export async function encodeHighlight({ input, output, plan, ffmpeg, run }) {
  run(ffmpeg, ["-hide_banner", "-loglevel", "error", "-nostdin", "-xerror", "-y", "-i", input,
    "-map", "0:v:0", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "24", "-maxrate", "1800k",
    "-bufsize", "3600k", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output], { timeout: 180_000 });
  const probe = JSON.parse(run(join(dirname(ffmpeg), "ffprobe.exe"), ["-v", "error", "-show_streams",
    "-show_format", "-of", "json", output]));
  const duration = Number(probe.format?.duration);
  const expected = (plan.endTick - plan.startTick) / 64;
  const [video] = probe.streams ?? [];
  if (probe.streams?.length !== 1 || video.codec_name !== "h264" || video.width !== 1280 || video.height !== 720 ||
      !Number.isFinite(duration) || Math.abs(duration - expected) > 1.5 || (await stat(output)).size > maxBytes) {
    throw new Error("The MP4 failed the duration, video format or size check.");
  }
  return output;
}
