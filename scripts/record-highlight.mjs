import { openAsBlob } from "node:fs";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { findRecordingHighlights } from "../src/replay/highlights.ts";
import { parseReplay } from "../src/replay/parse.ts";
import { players } from "../src/data/players.ts";

const rosterNames = new Map(players.map(player => [player.steamId, player.name]));
const roster = new Set(rosterNames.keys());
const maxBytes = 8 * 1024 * 1024;

export async function recordingPlan(demo, map) {
  const ticks = new Map();
  const review = await parseReplay(await openAsBlob(demo), () => {}, ticks);
  if (review.map !== map) throw new Error("map mismatch");
  const clips = findRecordingHighlights(review.rounds, roster)
    .map(({ attackerId, round, name, kills, momentMs, startMs, endMs }) => {
      // CS2 demo playback uses 64 ticks per second.
      const base = ticks.get(round);
      return {
        clip: { round, name, player: rosterNames.get(attackerId), kills, momentMs },
        steamId: attackerId,
        startTick: base + Math.floor(startMs * 64 / 1000),
        endTick: base + Math.ceil(endMs * 64 / 1000),
      };
    });
  return { review, clips };
}

export async function recordHighlights({ demo, plan, settings, temp, run, steamIdle }) {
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
  const config = join(temp, "recording.json");
  await writeFile(config, JSON.stringify({
    demoPath: demo,
    outputFolderPath: captureDir,
    recordingSystem: "CS",
    recordingOutput: "video",
    encoderSoftware: "FFmpeg",
    width: 1280,
    height: 720,
    framerate: 30,
    trueView: true,
    closeGameAfterRecording: true,
    keepRawFilesOnGameError: false,
    concatenateSequences: false,
    ffmpegSettings: {
      customLocationEnabled: true,
      customExecutableLocation: ffmpeg,
      videoContainer: "mp4",
      videoCodec: "libx264",
      audioCodec: "aac",
      audioBitrate: 128,
      constantRateFactor: 23,
      inputParameters: "",
      outputParameters: "",
    },
    sequences: plan.clips.map(({ clip, steamId, startTick, endTick }, index) => ({
      number: index + 1, startTick, endTick,
      playerCameras: [{ tick: startTick, playerSteamId: steamId, playerName: clip.name }],
      playerVoicesEnabled: false,
      recordAudio: true,
      showXRay: false,
      showAssists: true,
      showOnlyDeathNotices: true,
      deathNoticesDuration: 5,
      playersOptions: [],
      cameras: [],
      // Reapply both demo-voice masks before each capture starts.
      cfg: "tv_listen_voice_indices 0\ntv_listen_voice_indices_h 0\nhud_saytext_time 0",
    })),
  }));
  csdmCommand(["video", "--config-file", config], 900_000);

  const files = (await readdir(captureDir, { recursive: true, withFileTypes: true }))
    .filter(file => file.isFile() && file.name.endsWith(".mp4"));
  if (files.length !== plan.clips.length) throw new Error("The recorder did not produce all requested MP4s.");
  const rendered = [];
  for (const [index, sequence] of plan.clips.entries()) {
    const { clip, startTick, endTick } = sequence;
    const file = files.find(file => file.name === `sequence-${index + 1}-tick-${startTick}-to-${endTick}.mp4`);
    if (!file) throw new Error(`Recording for round ${clip.round} is missing.`);
    const output = join(temp, `round-${clip.round}.mp4`);
    await encodeHighlight({ input: join(file.parentPath, file.name), output, sequence, ffmpeg, run });
    const poster = join(temp, `round-${clip.round}.jpg`);
    run(ffmpeg, ["-v", "error", "-nostdin", "-y", "-ss", "2.5", "-i", output, "-frames:v", "1",
      "-vf", "scale=960:-2", "-q:v", "4", poster], { timeout: 30_000 });
    rendered.push({ clip, output, poster });
  }
  return rendered;
}

async function encodeHighlight({ input, output, sequence, ffmpeg, run }) {
  run(ffmpeg, ["-hide_banner", "-loglevel", "error", "-nostdin", "-xerror", "-y", "-i", input,
    "-map", "0:v:0", "-map", "0:a:0", "-c:a", "aac", "-b:a", "128k", "-af", "volume=0.75", "-shortest",
    "-c:v", "libx264", "-preset", "fast", "-crf", "24", "-maxrate", "1750k", "-bufsize", "3500k",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", output], { timeout: 180_000 });
  const probe = JSON.parse(run(join(dirname(ffmpeg), "ffprobe.exe"), ["-v", "error", "-show_streams",
    "-show_format", "-of", "json", output]));
  const expected = (sequence.endTick - sequence.startTick) / 64;
  const [video, audio] = probe.streams ?? [];
  if (probe.streams?.length !== 2 || video.codec_name !== "h264" || video.width !== 1280 || video.height !== 720 ||
      audio.codec_name !== "aac" || ![video, audio].every(stream => Math.abs(Number(stream.duration) - expected) <= 1.5) ||
      (await stat(output)).size > maxBytes) {
    throw new Error(`${basename(output)} failed the duration, audio, video format or size check.`);
  }
}
