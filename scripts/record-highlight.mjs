import { openAsBlob } from "node:fs";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { findRecordingHighlights, findReverseHighlights } from "../src/replay/highlights.ts";
import { parseReplay } from "../src/replay/parse.ts";
import { players } from "../src/data/players.ts";
import { clipHudVersion, highlightClipKey } from "../src/replay/video-format.ts";
import { clipHud, clipHudSubtitles } from "./clip-hud.mjs";
import { rebuildClip } from "./highlight-refresh.mjs";

const rosterNames = new Map(players.map(player => [player.steamId, player.name]));
const roster = new Set(rosterNames.keys());
const maxBytes = 8 * 1024 * 1024;

export async function recordingPlan(demo, map, {
  reserved = [], positive = true, reverse = true, reverseKinds, editorial = false, existingClips = [], aliases, refresh,
} = {}) {
  const evidence = new Map();
  const review = await parseReplay(await openAsBlob(demo), () => {}, evidence, aliases);
  if (review.map !== map) throw new Error("map mismatch");
  const keys = new Set(reserved.map(highlightClipKey));
  const plays = positive || editorial || refresh ? findRecordingHighlights(review.rounds, roster, evidence) : [];
  const setbacks = reverse || refresh ? findReverseHighlights(roster, evidence) : [];
  function sequence(clip, { attackerId, segments }, assetVersion) {
    const details = evidence.get(clip.round);
    const windows = segments.map(({ startMs, endMs }) => ({
      startTick: details.tick + Math.floor(startMs * 64 / 1000),
      endTick: details.tick + Math.ceil(endMs * 64 / 1000),
    }));
    const cues = clipHud({ playerId: attackerId, round: details, segments: windows });
    const subtitles = cues.length ? clipHudSubtitles(cues, clip.player ?? clip.name) : undefined;
    return {
      clip: { ...clip, hasHud: Boolean(subtitles), hudVersion: clipHudVersion },
      steamId: attackerId, segments: windows, subtitles, assetVersion,
    };
  }
  if (refresh) {
    const skipped = [];
    const candidates = [...plays, ...setbacks];
    const clips = refresh.flatMap(target => {
      const { clip, version } = target;
      const play = rebuildClip(target, candidates, evidence.get(clip.round), rosterNames, aliases);
      if (!play) { skipped.push(target); return []; }
      const updated = { ...clip, context: play.context ?? clip.context };
      if (clip.kind === "one-tap") updated.singleShot = play.singleShot;
      return [sequence(updated, play, version)];
    });
    return { review, clips, skipped };
  }
  const revisedClips = editorial ? existingClips.map(clip => {
    const play = plays.find(candidate => candidate.round === clip.round && candidate.momentMs === clip.momentMs &&
      (clip.player === rosterNames.get(candidate.attackerId) || clip.name === candidate.name));
    if (!play) return clip;
    return { ...clip, context: play.context, singleShot: clip.kind === "one-tap" ? play.singleShot : undefined };
  }) : existingClips;
  const candidates = [
    ...plays.filter(play => positive || play.kind === "ninja-defuse" || play.kind === "flash-setup"),
    ...(reverse ? setbacks.filter(clip => !reverseKinds || reverseKinds.includes(clip.kind)) : []),
  ];
  const clips = candidates.map(play => {
    const { attackerId, round, name, kills, momentMs, kind, clutch, affected, whiff, context, singleShot } = play;
    let clip = { round, name, player: rosterNames.get(attackerId), kills, momentMs, kind, clutch, affected, whiff, context, singleShot };
    for (let sequence = 2; keys.has(highlightClipKey(clip)); sequence++) clip = { ...clip, sequence };
    keys.add(highlightClipKey(clip));
    return sequence(clip, play);
  });
  return { review, clips, revisedClips };
}

export async function recordHighlights({ demo, plan, settings, temp, run, steamIdle, progress = () => {} }) {
  if (!steamIdle()) throw new Error("Leave Steam open and close CS2 to record.");
  const { csdm, ffmpeg } = settings;
  const cli = join(dirname(csdm), "resources", "app.asar", "cli.js");
  const csdmCommand = (args, timeout) => run(csdm, [cli, ...args], {
    timeout, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
  });
  csdmCommand(["analyze", demo, "--quiet"], 240_000);
  const windows = plan.clips.flatMap(({ clip, steamId, segments }) =>
    segments.map(segment => ({ ...segment, segment, clip, steamId })))
    .sort((a, b) => a.startTick - b.startTick || a.endTick - b.endTick);
  const captured = new Map();
  const batchSize = 8;
  for (let offset = 0; offset < windows.length; offset += batchSize) {
    if (!steamIdle()) throw new Error("Close CS2 and keep Steam open to resume recording on the next run.");
    const batch = windows.slice(offset, offset + batchSize);
    const captureDir = join(temp, `recording-${offset}`);
    await mkdir(captureDir);
    const config = join(captureDir, "recording.json");
    await writeFile(config, JSON.stringify(captureConfig(demo, captureDir, ffmpeg, batch)));
    await progress("recording", offset, windows.length);
    csdmCommand(["video", "--config-file", config], 900_000);
    const files = (await readdir(captureDir, { recursive: true, withFileTypes: true }))
      .filter(file => file.isFile() && file.name.endsWith(".mp4"));
    for (const [index, { clip, segment, startTick, endTick }] of batch.entries()) {
      const file = files.find(file => file.name === `sequence-${index + 1}-tick-${startTick}-to-${endTick}.mp4`);
      if (!file) throw new Error(`Recording for round ${clip.round} is missing.`);
      captured.set(segment, join(file.parentPath, file.name));
    }
  }
  const rendered = [];
  for (const sequence of plan.clips) {
    const { clip, segments, subtitles } = sequence;
    await progress("editing", rendered.length, plan.clips.length);
    const file = `round-${highlightClipKey(clip)}${sequence.assetVersion ? `-v${sequence.assetVersion}` : ""}`;
    const output = join(temp, `${file}.mp4`);
    const inputs = segments.map(segment => captured.get(segment));
    const hud = subtitles ? `${file}.ass` : undefined;
    if (hud) await writeFile(join(temp, hud), subtitles);
    await encodeHighlight({ inputs, output, segments, ffmpeg, run, hud });
    const poster = join(temp, `${file}.jpg`);
    run(ffmpeg, ["-v", "error", "-nostdin", "-y", "-ss", "2.5", "-i", output, "-frames:v", "1",
      "-vf", "scale=960:-2", "-q:v", "4", poster], { timeout: 30_000 });
    rendered.push({ clip, output, poster, assetVersion: sequence.assetVersion });
  }
  return rendered;
}

function captureConfig(demoPath, outputFolderPath, ffmpeg, batch) {
  return {
    demoPath,
    outputFolderPath,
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
    sequences: batch.map(({ clip, steamId, startTick, endTick }, index) => ({
      number: index + 1, startTick, endTick,
      playerCameras: [{ tick: startTick, playerSteamId: steamId, playerName: clip.name }],
      playerVoicesEnabled: false,
      recordAudio: true,
      showXRay: false,
      showAssists: true,
      showOnlyDeathNotices: false,
      deathNoticesDuration: 0,
      playersOptions: [],
      cameras: [],
      cfg: [
        "tv_listen_voice_indices 0", "tv_listen_voice_indices_h 0", "hud_saytext_time 0",
        "hud_deathnotice_time 0", "cl_drawhud_force_deathnotices -1",
      ].join("\n"),
    })),
  };
}

export async function encodeHighlight({ inputs, output, segments, ffmpeg, run, hud }) {
  const expected = segments.reduce((sum, part) => sum + (part.endTick - part.startTick) / 64, 0);
  const maxRate = Math.min(1750, Math.floor(7 * 1024 * 1024 * 8 / (expected * 1000) - 128));
  const maps = inputs.length === 1 ? [
    "-map", "0:v:0", "-map", "0:a:0", "-af", "volume=0.75", ...(hud ? ["-vf", `ass=${hud}`] : []),
  ] : [
    "-filter_complex", inputs.map((_, index) =>
      `[${index}:v]setpts=PTS-STARTPTS[v${index}];[${index}:a]asetpts=PTS-STARTPTS[a${index}];`).join("") +
      inputs.map((_, index) => `[v${index}][a${index}]`).join("") +
      `concat=n=${inputs.length}:v=1:a=1[${hud ? "joined" : "video"}][mixed];[mixed]volume=0.75[audio]` +
      (hud ? `;[joined]ass=${hud}[video]` : ""),
    "-map", "[video]", "-map", "[audio]",
  ];
  run(ffmpeg, ["-hide_banner", "-loglevel", "error", "-nostdin", "-xerror", "-y", ...inputs.flatMap(input => ["-i", input]),
    ...maps, "-c:a", "aac", "-b:a", "128k", "-shortest",
    "-c:v", "libx264", "-preset", "fast", "-crf", "24", "-maxrate", `${maxRate}k`, "-bufsize", `${2 * maxRate}k`,
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", output], { timeout: 180_000, cwd: dirname(output) });
  const probe = JSON.parse(run(join(dirname(ffmpeg), "ffprobe.exe"), ["-v", "error", "-show_streams",
    "-show_format", "-of", "json", output]));
  const [video, audio] = probe.streams ?? [];
  if (probe.streams?.length !== 2 || video.codec_name !== "h264" || video.width !== 1280 || video.height !== 720 ||
      audio.codec_name !== "aac" || ![video, audio].every(stream => Math.abs(Number(stream.duration) - expected) <= 1.5) ||
      (await stat(output)).size > maxBytes) {
    throw new Error(`${basename(output)} failed the duration, audio, video format or size check.`);
  }
}
