import { execFileSync } from "node:child_process";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { playerIds, players } from "../shared/players.ts";
import { parseMatchShareCode, shareCodeAlphabet } from "../src/replay/share-code.ts";
import { matchTeamGame, replayUrl } from "./steam-matches.mjs";

const day = 86_400_000;
const steam = "https://api.steampowered.com/ICSGOPlayers_730/GetNextMatchSharingCode/v1/";

export function decodeSteamMatch(code) {
  const share = parseMatchShareCode(code);
  if (!share) return;
  let value = 0n;
  for (const character of share.slice(5).replaceAll("-", "").split("").reverse()) {
    value = value * 57n + BigInt(shareCodeAlphabet.indexOf(character));
  }
  if (value >= 1n << 144n) return;
  const bytes = Buffer.from(value.toString(16).padStart(36, "0"), "hex");
  return [
    bytes.readBigUInt64LE(0).toString(),
    bytes.readBigUInt64LE(8).toString(),
    bytes.readUInt16LE(16).toString(),
  ];
}

export function steamProtection(mode, input) {
  const interactive = mode === "api-key";
  const env = { ...process.env };
  // Windows PowerShell must load its own modules when launched from PowerShell 7.
  for (const name of Object.keys(env)) if (name.toLowerCase() === "psmodulepath") delete env[name];
  const executable = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  try {
    return execFileSync(
      executable,
      [
        "-NoLogo",
        "-NoProfile",
        ...(interactive ? [] : ["-NonInteractive"]),
        "-ExecutionPolicy",
        "RemoteSigned",
        "-File",
        join(import.meta.dirname, "steam-protect.ps1"),
        mode,
        ...(interactive ? [input] : []),
      ],
      {
        env,
        encoding: "utf8",
        windowsHide: true,
        ...(interactive ? { stdio: "inherit" } : { input, timeout: 15_000, stdio: ["pipe", "pipe", "pipe"] }),
      },
    );
  } catch {
    throw new Error("Windows couldn’t access the saved Steam setup for this account.");
  }
}

export async function readLocal(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export async function writeLocal(path, text) {
  const temp = `${path}.${process.pid}.tmp`;
  try {
    await writeFile(temp, text);
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

export function steamSetupPaths(home) {
  const root = join(home, "team-steam");
  return {
    root,
    apiKey: join(root, "api-key.txt"),
    invite: join(root, "invite.txt"),
    state: join(root, "state.json"),
    connection: (steamId) => join(root, `${steamId}.txt`),
  };
}

export async function nextTeamShareCode({ steamId, authCode }, apiKey, knownCode, request = fetch) {
  const url = new URL(steam);
  url.search = new URLSearchParams({ key: apiKey, steamid: steamId, steamidkey: authCode, knowncode: knownCode });
  try {
    const response = await request(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (response.status === 412) return { health: "Steam needs a fresh starting match token." };
    if (response.status === 401 || response.status === 403)
      return { health: "Steam rejected the game authentication code or recorder API key." };
    if (response.status === 202) return { current: true };
    if (response.ok) {
      const nextCode = (await response.json())?.result?.nextcode;
      if (nextCode === "n/a") return { current: true };
      if (typeof nextCode === "string" && nextCode !== knownCode && decodeSteamMatch(nextCode))
        return { nextCode };
    }
  } catch {
    /* The request URL includes credentials. Keep errors out of logs and recorder status. */
  }
  return { retry: true };
}

function keepMatchInfo(info, owners) {
  const last = info.roundstats_legacy ?? info.roundstatsall?.at(-1);
  const accountIds = last?.reservation?.account_ids ?? [];
  if (!accountIds.length) return null;
  const ids = new Set(accountIds.filter(Boolean).map((id) => String(76561197960265728n + BigInt(id))));
  if (!owners.some((id) => ids.has(id)) || [...ids].filter((id) => playerIds.has(id)).length < 2) return;
  // Steam can expose the roster before the demo URL is ready.
  if (!replayUrl(info)) return null;
  return {
    matchtime: info.matchtime,
    roundstats_legacy: {
      reservation: { account_ids: accountIds },
      team_scores: last.team_scores,
      match_duration: last.match_duration,
      map: last.map,
    },
  };
}

export async function collectTeammateMatches({
  state,
  accounts,
  feed,
  getNextCode,
  getMatchInfo,
  isIdle,
  save,
  now = Date.now(),
}) {
  const active = new Set(accounts.filter((account) => account.authCode).map((account) => account.steamId));
  for (const id of Object.keys(state.cursors)) if (!active.has(id)) delete state.cursors[id];
  for (const [id, item] of Object.entries(state.matches)) {
    item.owners = item.owners.filter((owner) => active.has(owner));
    if (!item.owners.length || now - item.seenAt > 30 * day) delete state.matches[id];
  }
  function remember(code, owner) {
    const matchId = decodeSteamMatch(code)?.[0];
    if (!matchId) return;
    const item = (state.matches[matchId] ??= { code, owners: [], seenAt: now });
    if (!item.owners.includes(owner)) item.owners.push(owner);
  }

  for (const account of accounts) {
    if (!active.has(account.steamId)) continue;
    const previous = state.cursors[account.steamId];
    const cursor =
      previous?.connectionId === account.connectionId
        ? previous
        : { connectionId: account.connectionId, code: account.shareCode };
    state.cursors[account.steamId] = cursor;
    if (cursor.retryAt > now) continue;
    for (let step = 0; step < 12; step++) {
      const result = await getNextCode(account, cursor.code);
      if (result.retry) {
        cursor.health = "Steam is temporarily unavailable. Nupix will retry.";
        break;
      }
      if (result.health) {
        cursor.health = result.health;
        cursor.blocked = true;
        cursor.retryAt = now + day / 4;
        break;
      }
      if (!cursor.verified) remember(cursor.code, account.steamId);
      cursor.verified = true;
      cursor.health = "Connected";
      delete cursor.retryAt;
      delete cursor.blocked;
      if (result.current) break;
      remember(result.nextCode, account.steamId);
      cursor.code = result.nextCode;
    }
    await save(state);
  }

  const missingOwners = new Set(feed.flatMap((game) => game.stats.map((player) => player.steam64_id)));
  const pending = Object.values(state.matches).filter((item) =>
    item.owners.some((owner) => {
      const cursor = state.cursors[owner];
      return missingOwners.has(owner) && cursor?.verified && !cursor.blocked;
    }),
  );
  // Resolve metadata before downloading the recording. Personal games never reach the demo downloader.
  for (const item of pending.filter((item) => !item.checked && !(item.retryAt > now)).slice(0, 4)) {
    if (!isIdle()) break;
    try {
      const info = await getMatchInfo(decodeSteamMatch(item.code));
      if (info) {
        item.info = keepMatchInfo(info, item.owners);
        item.checked = item.info !== null || now - item.seenAt >= 2 * day;
        if (!item.checked) item.retryAt = now + 3_600_000;
      } else item.retryAt = now + 3_600_000;
    } catch {
      item.retryAt = now + 3_600_000;
    }
    await save(state);
  }
  await save(state);
  return pending
    .filter((item) => item.info && matchTeamGame(item.info, feed))
    .map((item) => ({ info: item.info }));
}

export async function readSyncState(paths) {
  const saved = await readLocal(paths.state);
  return saved ? JSON.parse(saved) : { cursors: {}, matches: {} };
}

export async function discoverTeammateMatches(home, options) {
  const paths = steamSetupPaths(home);
  const key = await readLocal(paths.apiKey);
  if (!key) return [];
  const accounts = [];
  for (const { steamId } of players) {
    const file = await readLocal(paths.connection(steamId));
    if (file) accounts.push(JSON.parse(steamProtection("unprotect", file)));
  }
  const state = await readSyncState(paths);
  if (!accounts.length && !Object.keys(state.cursors).length) return [];
  const apiKey = steamProtection("unprotect", key);
  await mkdir(paths.root, { recursive: true });
  return collectTeammateMatches({
    ...options,
    accounts,
    state,
    getNextCode: (account, code) => nextTeamShareCode(account, apiKey, code),
    save: (current) => writeLocal(paths.state, JSON.stringify(current)),
  });
}
