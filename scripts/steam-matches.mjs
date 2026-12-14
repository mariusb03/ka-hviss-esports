import { BinaryReader } from "@bufbuild/protobuf/wire";
import { decodeMatchInfo } from "cs2parser/browser";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { playerIds, uniquePlayerRows } from "../shared/players.ts";

export function readMatchList(bytes) {
  const reader = new BinaryReader(bytes);
  const matches = [];
  while (reader.pos < reader.len) {
    const [field, wire] = reader.tag();
    if (field === 4 && wire === 2) matches.push(decodeMatchInfo(reader.bytes()));
    else reader.skip(wire, field);
  }
  return matches;
}

export function matchTeamGame(info, feed) {
  const last = info.roundstats_legacy ?? info.roundstatsall?.at(-1);
  if (!last?.reservation || last.team_scores?.length !== 2) return;
  const accountIds = last.reservation.account_ids;
  const steamIds = new Set(accountIds.filter(Boolean).map((id) => String(76561197960265728n + BigInt(id))));
  const scores = [...last.team_scores].sort((a, b) => a - b).join("-");
  const start = info.matchtime * 1000;
  const end = start + (last.match_duration ?? 0) * 1000;
  const candidates = feed.filter((game) => {
    if (!game.data_source.startsWith("matchmaking") || !/^[a-f0-9-]{36}$/i.test(game.id)) return false;
    if (game.team_scores?.length !== 2) return false;
    if (game.stats.some((player) => !steamIds.has(player.steam64_id))) return false;
    const sameTeam = new Map();
    for (const player of uniquePlayerRows(game.stats)) {
      if (playerIds.has(player.steam64_id)) {
        const side = player.initial_team_number;
        sameTeam.set(side, (sameTeam.get(side) ?? 0) + 1);
      }
    }
    const finish = Date.parse(game.finished_at);
    const score = game.team_scores
      .map((t) => t.score)
      .sort((a, b) => a - b)
      .join("-");
    return (
      Math.max(0, ...sameTeam.values()) >= 2 &&
      score === scores &&
      Math.min(Math.abs(finish - start), Math.abs(finish - end)) <= 300_000
    );
  });
  if (candidates.length === 1) return candidates[0];
}

export function replayUrl(info) {
  const raw = (info.roundstats_legacy ?? info.roundstatsall?.at(-1))?.map;
  if (!raw || !URL.canParse(raw)) return;
  const url = new URL(raw);
  if (
    !/^https?:$/.test(url.protocol) ||
    !/^replay\d+\.valve\.net$/.test(url.host) ||
    !/^\/730\/\d+_\d+\.dem\.bz2$/.test(url.pathname) ||
    url.username ||
    url.password
  )
    return;
  return url;
}

export async function verifySharedDemo(directory, game) {
  const files = await readdir(directory);
  const demos = files.filter((file) => file.endsWith(".dem") && files.includes(`${file}.info`));
  if (demos.length !== 1) throw new Error("The share code didn’t produce a demo and its Valve match details.");
  const file = join(directory, demos[0]);
  const info = decodeMatchInfo(await readFile(`${file}.info`));
  if (matchTeamGame(info, [game]) !== game) {
    throw new Error(
      "The downloaded demo doesn’t match the selected Nupix game. Check the share code and try again.",
    );
  }
  return { file, info };
}
