import assert from "node:assert/strict";
import test from "node:test";
import { matchTeamGame, replayUrl } from "../scripts/steam-matches.mjs";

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
