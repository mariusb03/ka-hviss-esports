import { closeSync, openSync, readSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Recorder MP4s use faststart. Only read the leading ftyp/moov/mvhd boxes.
// Unknown layouts and missing assets fall back to browser metadata.
export function movieSeconds(header: Buffer) {
  if (header.length < 64 || header.toString("ascii", 4, 8) !== "ftyp") return;
  const moov = header.readUInt32BE(0);
  if (moov < 16 || moov + 48 > header.length || header.toString("ascii", moov + 4, moov + 8) !== "moov") return;
  const movie = moov + 8;
  if (header.toString("ascii", movie + 4, movie + 8) !== "mvhd") return;
  const version = header[movie + 8];
  if (version > 1) return;
  const scale = header.readUInt32BE(movie + (version ? 28 : 20));
  const duration = version ? Number(header.readBigUInt64BE(movie + 32)) : header.readUInt32BE(movie + 24);
  if (!scale || !duration || !Number.isSafeInteger(duration) || duration === 0xffffffff) return;
  return Math.ceil(duration / scale);
}

export function clipRuntimes(directory: string) {
  const result: Record<string, number> = {};
  const header = Buffer.alloc(128);
  for (const file of readdirSync(directory, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".mp4")) continue;
    const fd = openSync(join(directory, file), "r");
    try {
      const seconds = movieSeconds(header.subarray(0, readSync(fd, header)));
      if (seconds) result["/highlight-videos/" + file.replaceAll("\\", "/")] = seconds;
    } finally {
      closeSync(fd);
    }
  }
  return result;
}
