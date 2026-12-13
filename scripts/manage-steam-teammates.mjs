import { constants, generateKeyPairSync, privateDecrypt, randomUUID } from "node:crypto";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { players } from "../shared/players.ts";
import { steamAuthCode } from "../src/replay/steam-setup.ts";
import {
  decodeSteamMatch,
  nextTeamShareCode,
  readLocal,
  readSyncState,
  steamProtection,
  steamSetupPaths,
  writeLocal,
} from "./steam-teammates.mjs";

const home = join(process.env.LOCALAPPDATA, "KaHvissReplaySync");
const paths = steamSetupPaths(home);
const [command, argument] = process.argv.slice(2);

async function invite() {
  const existing = await readLocal(paths.invite);
  if (existing) return JSON.parse(steamProtection("unprotect", existing));
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "der" },
  });
  const keys = { privateKey, publicKey: publicKey.toString("base64url") };
  await writeLocal(paths.invite, steamProtection("protect", JSON.stringify(keys)));
  return keys;
}

async function importSetup(file) {
  if (!file) throw new Error("Pass the path to the teammate’s encrypted setup file.");
  const keyFile = await readLocal(paths.apiKey);
  if (!keyFile) throw new Error("Save the recorder’s Steam Web API key with the api-key command first.");
  const localInvite = await readLocal(paths.invite);
  if (!localInvite) throw new Error("Create an invite on this recorder before importing a setup file.");
  const { privateKey } = JSON.parse(steamProtection("unprotect", localInvite));
  let account;
  try {
    const data = JSON.parse(await readFile(file, "utf8"));
    if (data.version !== 1 || !/^[A-Za-z0-9+/]{342}==$/.test(data.encrypted)) throw new Error();
    const encrypted = Buffer.from(data.encrypted, "base64");
    account = JSON.parse(
      privateDecrypt(
        { key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
        encrypted,
      ),
    );
  } catch {
    throw new Error("This setup file could not be opened. Ask the teammate to use this PC’s invite again.");
  }
  const player = players.find((player) => player.steamId === account?.steamId);
  if (
    !player ||
    typeof account.authCode !== "string" ||
    !steamAuthCode.test(account.authCode) ||
    typeof account.shareCode !== "string" ||
    !decodeSteamMatch(account.shareCode)
  ) {
    throw new Error("The file needs a Nupix roster member, a game authentication code and a valid match token.");
  }
  const verified = await nextTeamShareCode(account, steamProtection("unprotect", keyFile), account.shareCode);
  if (verified.health) throw new Error(verified.health);
  if (verified.retry) throw new Error("Steam couldn’t verify the setup right now. Try importing again later.");
  const settings = {
    steamId: player.steamId,
    authCode: account.authCode,
    shareCode: account.shareCode,
    connectionId: randomUUID(),
  };
  await writeLocal(paths.connection(player.steamId), steamProtection("protect", JSON.stringify(settings)));
  console.log(
    `${player.name} is connected. The Windows recorder will check this account during its next Steam sync.`,
  );
}

try {
  await mkdir(paths.root, { recursive: true });
  if (command === "invite") {
    console.log(`https://nupix.vercel.app/#steam-setup?key=${(await invite()).publicKey}`);
  } else if (command === "api-key") {
    steamProtection("api-key", paths.apiKey);
    console.log("The recorder’s Steam Web API key is saved for this Windows account.");
  } else if (command === "import") {
    await importSetup(argument);
  } else if (command === "status") {
    const state = await readSyncState(paths);
    const key = await readLocal(paths.apiKey);
    console.log(key ? "Recorder API key saved." : "Recorder API key is missing. Run the api-key command.");
    for (const player of players) {
      const saved = await readLocal(paths.connection(player.steamId));
      const cursor = state.cursors[player.steamId];
      const connected = saved && JSON.parse(steamProtection("unprotect", saved));
      const health = !connected
        ? "Not connected"
        : connected.connectionId === cursor?.connectionId
          ? (cursor.health ?? "Waiting for the first Steam check")
          : "Waiting for the first Steam check";
      console.log(`${player.name} (${player.steamId})  ${health}`);
    }
  } else if (command === "remove") {
    const player = players.find((player) => player.steamId === argument);
    if (!player) throw new Error("Run status to find the roster member’s Steam ID.");
    await rm(paths.connection(player.steamId), { force: true });
    console.log(`${player.name} was disconnected from this recorder.`);
  } else {
    throw new Error("Use invite, api-key, import <setup file>, status or remove <Steam ID>.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
