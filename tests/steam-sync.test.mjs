import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { matchTeamGame, replayUrl, verifySharedDemo } from "../scripts/steam-matches.mjs";
import { parseMatchShareCode } from "../src/replay/share-code.ts";

const ids = ["76561198285667407","76561198815099525"];
const info = {
  matchtime: 1_800_000_000,
  roundstatsall: [{
    reservation: { account_ids: ids.map(id => Number(BigInt(id) - 76561197960265728n)) },
    team_scores: [10,13], match_duration: 1900,
    map: "http://replay100.valve.net/730/123456_789012.dem.bz2",
  }],
};
const game = {
  id:"abcdef01-2345-6789-abcd-ef0123456789", data_source:"matchmaking",
  finished_at: new Date((info.matchtime+1900)*1000).toISOString(),
  team_scores:[{score:13},{score:10}],
  stats:ids.map(steam64_id => ({steam64_id, initial_team_number:3})),
};
test("Steam sync identifies a unique team match by players, scores and time", () => {
  assert.equal(matchTeamGame(info,[game]), game);
  assert.equal(matchTeamGame(info,[game,{...game}]), undefined);
  for (const changed of [
    {finished_at: "2010-01-01T12:00:00Z"}, {team_scores:[{score:13},{score:9}]},
    {stats: game.stats.slice(1)}, {stats:[game.stats[0],{...game.stats[1],initial_team_number:2}]},
    {stats:[...game.stats, {steam64_id:"unknown",initial_team_number:3}]}, {data_source:"faceit"},
  ]) assert.equal(matchTeamGame(info,[{...game,...changed}]), undefined);
});
test("the downloader only accepts Valve replay archives", () => {
  assert.equal(replayUrl(info).hostname, "replay100.valve.net");
  for (const url of ["http://127.0.0.1/730/123_456.dem.bz2","https://replay2.valve.net/other","https://replay2.valve.net.example.com/730/123_456.dem.bz2"]) {
    assert.equal(replayUrl({roundstatsall:[{map:url}]}), undefined);
  }
});

test("match share codes preserve Valve’s case-sensitive characters", () => {
  const code = "CSGO-ABCDE-FHJKL-mnopq-RSTUV-wxyz9";
  assert.equal(parseMatchShareCode(`  ${code}  `), code);
  assert.equal(parseMatchShareCode(`steam://rungame/730/76561200455233023/+csgo_download_match%20${code}`), code);
  for (const invalid of [code + "/extra", code.replace("9", "0"), "ABCD-ABCDE-ABCD",
    `https://example.com/?code=${code}`, `${code}" --output`]) {
    assert.equal(parseMatchShareCode(invalid), undefined);
  }
});

test("a teammate demo needs Valve metadata that matches the selected Nupix game", async t => {
  const folder = await mkdtemp(join(tmpdir(), "nupix-share-code-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const demo = join(folder, "shared.dem");
  const teammateIds = ["76561198170149487", "76561198390883769"];
  const teammateGame = { ...game, stats: teammateIds.map(steam64_id => ({ steam64_id, initial_team_number: 3 })) };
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
  await assert.rejects(verifySharedDemo(folder, { ...teammateGame, team_scores: [{ score: 13 }, { score: 11 }] }), /doesn’t match/);
});
