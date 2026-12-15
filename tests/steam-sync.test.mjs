import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { matchTeamGame, readMatchList, replayUrl, verifySharedDemo } from "../scripts/steam-matches.mjs";
import { collectTeammateMatches, decodeSteamMatch, nextTeamShareCode } from "../scripts/steam-teammates.mjs";
import { parseMatchShareCode } from "../src/replay/share-code.ts";

const ids = ["76561198285667407", "76561198815099525"];
const info = {
  matchtime: 1_800_000_000,
  roundstatsall: [
    {
      reservation: { account_ids: ids.map((id) => Number(BigInt(id) - 76561197960265728n)) },
      team_scores: [10, 13],
      match_duration: 1900,
      map: "http://replay100.valve.net/730/123456_789012.dem.bz2",
    },
  ],
};
const game = {
  id: "abcdef01-2345-6789-abcd-ef0123456789",
  data_source: "matchmaking",
  finished_at: new Date((info.matchtime + 1900) * 1000).toISOString(),
  team_scores: [{ score: 13 }, { score: 10 }],
  stats: ids.map((steam64_id) => ({ steam64_id, initial_team_number: 3 })),
};
test("Steam sync identifies a unique team match by players, scores and time", () => {
  assert.equal(matchTeamGame(info, [game]), game);
  assert.equal(matchTeamGame(info, [game, { ...game }]), undefined);
  for (const changed of [
    { finished_at: "2010-01-01T12:00:00Z" },
    { team_scores: [{ score: 13 }, { score: 9 }] },
    { team_scores: undefined },
    { stats: game.stats.slice(1) },
    { stats: [game.stats[0], game.stats[0]] },
    { stats: [game.stats[0], { ...game.stats[1], initial_team_number: 2 }] },
    { stats: [...game.stats, { steam64_id: "unknown", initial_team_number: 3 }] },
    { data_source: "faceit" },
  ])
    assert.equal(matchTeamGame(info, [{ ...game, ...changed }]), undefined);
});
test("the downloader only accepts Valve replay archives", () => {
  assert.equal(replayUrl(info).hostname, "replay100.valve.net");
  for (const url of [
    "http://127.0.0.1/730/123_456.dem.bz2",
    "https://replay2.valve.net/other",
    "https://replay2.valve.net.example.com/730/123_456.dem.bz2",
  ]) {
    assert.equal(replayUrl({ roundstatsall: [{ map: url }] }), undefined);
  }
});

test("match share codes preserve Valve’s case-sensitive characters", () => {
  const code = "CSGO-ABCDE-FHJKL-mnopq-RSTUV-wxyz9";
  assert.equal(parseMatchShareCode(`  ${code}  `), code);
  assert.equal(parseMatchShareCode(`steam://rungame/730/76561200455233023/+csgo_download_match%20${code}`), code);
  for (const invalid of [
    code + "/extra",
    code.replace("9", "0"),
    "ABCD-ABCDE-ABCD",
    `https://example.com/?code=${code}`,
    `${code}" --output`,
  ]) {
    assert.equal(parseMatchShareCode(invalid), undefined);
  }
});

test("a teammate demo needs Valve metadata that matches the selected Nupix game", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "nupix-share-code-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const demo = join(folder, "shared.dem");
  const teammateIds = ["76561198170149487", "76561198390883769"];
  const teammateGame = {
    ...game,
    stats: teammateIds.map((steam64_id) => ({ steam64_id, initial_team_number: 3 })),
  };
  const writer = new BinaryWriter();
  writer.tag(2, WireType.Varint).uint32(info.matchtime);
  writer.tag(5, WireType.LengthDelimited).fork();
  writer.tag(2, WireType.LengthDelimited).fork();
  for (const id of teammateIds) writer.tag(1, WireType.Varint).uint32(Number(BigInt(id) - 76561197960265728n));
  writer.join();
  writer.tag(12, WireType.Varint).int32(10).tag(12, WireType.Varint).int32(13);
  writer.tag(15, WireType.Varint).int32(1900);
  writer.join();

  await writeFile(demo, "demo fixture");
  await assert.rejects(verifySharedDemo(folder, teammateGame), /Valve match details/);
  await writeFile(`${demo}.info`, writer.finish());
  const matched = await verifySharedDemo(folder, teammateGame);
  assert.equal(matched.file, demo);
  assert.equal(matchTeamGame(matched.info, [teammateGame]), teammateGame);
  await assert.rejects(verifySharedDemo(folder, game), /doesn’t match/);
  await assert.rejects(
    verifySharedDemo(folder, { ...teammateGame, team_scores: [{ score: 13 }, { score: 11 }] }),
    /doesn’t match/,
  );
});

const seed = "CSGO-GADqf-jjyJ8-cSP2r-smZRo-TO2xK";
const next = "CSGO-GADqf-jjyJ8-cSP2r-smZRo-TO2xJ";
const account = { steamId: ids[0], authCode: "AAAA-BBBBB-CCCC", shareCode: seed, connectionId: "setup-one" };

test("the Steam helper receives the share code’s decimal match, reservation and TV port values", () => {
  assert.deepEqual(decodeSteamMatch(seed), ["3230642215713767580", "3230647599455273103", "55788"]);
  assert.equal(decodeSteamMatch("CSGO-99999-99999-99999-99999-99999"), undefined);
});

test("Steam history follows the authenticated next-code API and keeps secrets out of failures", async () => {
  const poll = (status, body) =>
    nextTeamShareCode(account, "fixture-key", seed, async (url, options) => {
      assert.equal(url.origin, "https://api.steampowered.com");
      assert.equal(url.searchParams.get("knowncode"), seed);
      assert.equal(url.searchParams.get("steamid"), account.steamId);
      assert.equal(url.searchParams.get("steamidkey"), account.authCode);
      assert.equal(options.redirect, "error");
      return new Response(body ? JSON.stringify(body) : null, { status });
    });
  assert.deepEqual(await poll(200, { result: { nextcode: next } }), { nextCode: next });
  assert.deepEqual(await poll(202), { current: true });
  assert.match((await poll(412)).health, /fresh starting match token/);
  assert.match((await poll(403)).health, /rejected/);
  assert.deepEqual(await poll(200, { result: { nextcode: seed } }), { retry: true });
  assert.deepEqual(
    await nextTeamShareCode(account, "fixture-key", seed, (url) => {
      throw new Error(url.href);
    }),
    { retry: true },
  );
});

test("teammate cursors survive a busy game and only return verified Nupix team matches", async () => {
  const state = { cursors: {}, matches: {} };
  const seen = [];
  const fetches = [];
  const solo = structuredClone(info);
  solo.roundstatsall[0].reservation.account_ids.pop();
  const inputs = {
    state,
    accounts: [account],
    feed: [game],
    async getNextCode(_account, code) {
      seen.push(code);
      return code === seed ? { nextCode: next } : { current: true };
    },
    async getMatchInfo([id]) {
      fetches.push(id);
      return id === decodeSteamMatch(seed)[0] ? solo : info;
    },
    isIdle: () => false,
    save: async (current) => assert.equal(current, state),
  };
  assert.deepEqual(await collectTeammateMatches(inputs), []);
  assert.deepEqual(seen.splice(0), [seed, next]);
  assert.deepEqual(fetches, []);
  assert.equal(state.cursors[account.steamId].code, next);
  const ready = await collectTeammateMatches({ ...inputs, isIdle: () => true });
  assert.deepEqual(seen, [next]);
  assert.equal(fetches.length, 2);
  assert.equal(ready.length, 1);
  assert.equal(matchTeamGame(ready[0].info, [game]), game);
  assert.deepEqual(await collectTeammateMatches({ ...inputs, accounts: [], isIdle: () => true }), []);
  assert.deepEqual(state.matches, {});
});

test("a delayed teammate replay becomes available without a new share code", async () => {
  const early = structuredClone(info);
  delete early.roundstatsall[0].map;
  let calls = 0;
  const options = {
    state: { cursors: {}, matches: {} },
    accounts: [account],
    feed: [game],
    getNextCode: async () => ({ current: true }),
    getMatchInfo: async () => (++calls === 1 ? early : info),
    isIdle: () => true,
    save: async () => {},
    now: 0,
  };
  assert.deepEqual(await collectTeammateMatches(options), []);
  assert.deepEqual(await collectTeammateMatches(options), []);
  assert.equal(calls, 1);
  assert.equal((await collectTeammateMatches({ ...options, now: 3600000 })).length, 1);
});

test("match lists skip unrelated fields, retain multiple entries and fail closed on truncated data", () => {
  const writer = new BinaryWriter();
  writer.tag(1, WireType.Varint).uint32(99);
  for (const start of [info.matchtime, info.matchtime + 3600]) {
    writer.tag(4, WireType.LengthDelimited).fork().tag(2, WireType.Varint).uint32(start).join();
  }
  const bytes = writer.finish();
  assert.deepEqual(
    readMatchList(bytes).map((m) => m.matchtime),
    [info.matchtime, info.matchtime + 3600],
  );
  assert.throws(() => readMatchList(bytes.slice(0, -1)));
  const legacy = { matchtime: info.matchtime, roundstats_legacy: info.roundstatsall[0] };
  const atOffset = (ms) => ({ ...game, finished_at: new Date(Date.parse(game.finished_at) + ms).toISOString() });
  assert.equal(matchTeamGame(legacy, [atOffset(300000)])?.id, game.id);
  assert.equal(matchTeamGame(legacy, [atOffset(300001)]), undefined);
});

test("blocked teammate history stops queued replay lookups until the connection is verified again", async () => {
  const state = { cursors: {}, matches: {} };
  let polls = 0;
  let lookups = 0;
  const poll = (now) =>
    collectTeammateMatches({
      now,
      state,
      accounts: [account],
      feed: [game],
      save: async () => {},
      isIdle: () => now > 0,
      getNextCode: async () => (++polls === 2 ? { health: "Reconnect" } : { current: true }),
      getMatchInfo: async () => {
        lookups++;
        return info;
      },
    });
  assert.deepEqual(await poll(0), []);
  assert.deepEqual(await poll(1), []);
  assert.equal(state.cursors[account.steamId].blocked, true);
  const retry = 1 + 6 * 3600000;
  assert.deepEqual(await poll(retry - 1), []);
  assert.equal(polls, 2);
  assert.equal(lookups, 0);
  assert.equal((await poll(retry)).length, 1);
  assert.equal(lookups, 1);
  assert.equal(state.cursors[account.steamId].blocked, undefined);
});
