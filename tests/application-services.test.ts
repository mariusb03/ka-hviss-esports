import assert from "node:assert/strict";
import { test } from "node:test";
import { getPlayer, type PlayerView } from "../server/application/playerService.ts";
import type { PlayerDataProvider } from "../server/application/ports/PlayerDataProvider.ts";
import { getRosterRatings } from "../server/application/ratingService.ts";
import { getTeamMatches } from "../server/application/teamMatches.ts";
import type { Match } from "../server/domain/match/matchTypes.ts";
import type { PlayerProfile } from "../server/domain/playerReport.ts";
import { players } from "../shared/players.ts";

const [first, second, third] = players;

function profile(steamId: string): PlayerProfile {
  return {
    steam64_id: steamId,
    name: "Provider name",
    ranks: { premier: 0, leetify: null, faceit: null, faceit_elo: null },
    rating: { aim: 0 },
    recent_matches: [],
  };
}

test("player views start concurrent reads and select the correct match method", async () => {
  const sourceProfile = { ...profile(first.steamId), extra: { value: null } };
  const rawHistory = { extra: [0] };
  const views: PlayerView[] = ["raw", "report", "comparison"];
  for (const view of views) {
    const calls: [string, string][] = [];
    const provider: PlayerDataProvider = {
      async profile(id) {
        calls.push(["profile", id]);
        return sourceProfile;
      },
      async matches(id) {
        calls.push(["matches", id]);
        return [];
      },
      async rawMatches(id) {
        calls.push(["rawMatches", id]);
        return rawHistory;
      },
    };
    const pending = getPlayer(provider, first.steamId, view);
    assert.deepEqual(calls, [
      ["profile", first.steamId],
      [view === "raw" ? "rawMatches" : "matches", first.steamId],
    ]);
    const result = await pending;
    if (view === "raw") {
      assert.ok("profile" in result && "matches" in result);
      assert.equal(result.profile, sourceProfile);
      assert.equal(result.matches, rawHistory);
    } else if (view === "report") {
      assert.ok("peakRating" in result);
      assert.equal(result.peakRating, 0);
      assert.deepEqual(result.detailedMatches, []);
    } else {
      assert.ok("premier" in result);
      assert.equal(result.premier.currentRating, 0);
      assert.deepEqual(result.matches, []);
    }
  }
});

test("player service propagates the original provider failure", async () => {
  const failure = new Error("Unexpected provider failure");
  const provider: PlayerDataProvider = {
    profile: async (id) => profile(id),
    matches: async () => {
      throw failure;
    },
    rawMatches: async () => [],
  };
  await assert.rejects(getPlayer(provider, first.steamId, "report"), (error) => error === failure);
});

function match(day: number, roster = [first, second]): Match {
  return {
    id: `leetify-${day}`,
    data_source: "matchmaking",
    data_source_match_id: `steam-${day}`,
    finished_at: `2026-11-${String(day).padStart(2, "0")}T12:00:00Z`,
    map_name: "de_nuke",
    team_scores: [
      { team_number: 2, score: 13 },
      { team_number: 3, score: 7 },
    ],
    stats: roster.map(({ name, steamId }) => ({
      steam64_id: steamId,
      name,
      initial_team_number: 2,
      total_kills: 20,
      total_deaths: 10,
      total_assists: 3,
      total_hs_kills: 5,
      kd_ratio: 2,
      leetify_rating: 0,
    })),
  };
}

test("team service preserves partial availability, recent limits, and full leaderboard history", async () => {
  const games = Array.from({ length: 20 }, (_, i) => match(i + 1));
  const historyCalls: string[] = [];
  const timeouts: (number | undefined)[] = [];
  const provider: Pick<PlayerDataProvider, "profile" | "matches"> = {
    async profile(id, timeout) {
      timeouts.push(timeout);
      return profile(id);
    },
    async matches(id) {
      historyCalls.push(id);
      if (id === first.steamId) return games;
      if (id === second.steamId) return [];
      throw new Error("History unavailable");
    },
  };

  for (const limit of [9, 18] as const) {
    const recent = await getTeamMatches(provider, { kind: "recent", limit });
    assert.equal(recent.kind, "recent");
    assert.equal(recent.availableHistories, 2);
    assert.deepEqual(
      recent.matches.map(({ id }) => id),
      games
        .slice(-limit)
        .reverse()
        .map(({ id }) => id),
    );
  }
  assert.deepEqual(timeouts, [3000, 3000]);

  const earlierReads = historyCalls.length;
  const pending = getTeamMatches(provider, { kind: "leaderboards" });
  assert.deepEqual(
    historyCalls.slice(earlierReads),
    players.map(({ steamId }) => steamId),
  );
  const leaderboards = await pending;
  assert.equal(leaderboards.kind, "leaderboards");
  assert.equal(leaderboards.availableHistories, 2);
  assert.equal(leaderboards.count, 20);
  const rows = leaderboards.rows();
  assert.equal(rows.length, 20);
  assert.equal(rows[0].key, "matchmaking:steam-20");
  assert.deepEqual(rows[0].teamScore, [13, 7]);
  assert.equal(timeouts.length, 2);
});

test("team service distinguishes unavailable histories, unknown IDs, and ineligible matches", async () => {
  const solo = match(1, [first]);
  let history: Match[] | undefined;
  const lookups: string[] = [];
  const provider: Pick<PlayerDataProvider, "profile" | "matches"> = {
    async profile(id) {
      lookups.push(id);
      return profile(id);
    },
    async matches(id) {
      if (history && id === first.steamId) return history;
      throw new Error("History unavailable");
    },
  };
  const single = (matchId: string) => getTeamMatches(provider, { kind: "single", matchId });
  assert.deepEqual(await single(solo.id), { kind: "histories-unavailable" });
  history = [];
  assert.deepEqual(await getTeamMatches(provider, { kind: "recent", limit: 9 }), {
    kind: "recent",
    matches: [],
    availableHistories: 1,
    profilesComplete: true,
  });
  lookups.length = 0;
  history = [solo];
  assert.deepEqual(await single("unknown"), { kind: "unknown-match" });
  assert.deepEqual(lookups, []);
  assert.deepEqual(await single(solo.id), { kind: "ineligible-match" });
  assert.deepEqual(lookups, [first.steamId]);
});

test("roster ratings preserve partial roster order and treat total failure as an empty result", async () => {
  let available = new Set([first.steamId, third.steamId]);
  const provider: Pick<PlayerDataProvider, "profile"> = {
    async profile(id) {
      if (!available.has(id)) throw new Error("Profile unavailable");
      return profile(id);
    },
  };
  const partial = await getRosterRatings(provider);
  assert.equal(partial.complete, false);
  assert.deepEqual(
    partial.players.map(({ name, steamId, currentRating, overview }) => [name, steamId, currentRating, overview]),
    [first, third].map(({ name, steamId }) => [name, steamId, 0, { aim: 0, utility: null, recentLeetify: null }]),
  );

  available.clear();
  assert.deepEqual(await getRosterRatings(provider), { players: [], complete: false });

  available = new Set(players.map(({ steamId }) => steamId));
  assert.equal((await getRosterRatings(provider)).complete, true);
});

test("a teammate alias enriches only the selected source, even when that teammate's profile fails", async () => {
  const original = match(6, [first]);
  const alias = { ...match(6, [second]), id: "alternate" };
  const collision = { ...match(6, [third]), id: "unrelated", data_source: "faceit" };
  const prior = Array.from({ length: 5 }, (_, i) => match(i + 1, [second]));
  alias.stats[0].leetify_rating = 0.08;
  const histories = new Map([
    [first.steamId, [original]],
    [second.steamId, [alias, ...prior]],
    [third.steamId, [collision]],
  ]);
  const calls: [string, number | undefined][] = [];
  const provider: Pick<PlayerDataProvider, "matches" | "profile"> = {
    async matches(id) {
      const games = histories.get(id);
      if (!games) throw new Error("Unavailable history");
      return games;
    },
    async profile(id, timeout) {
      calls.push([id, timeout]);
      if (id !== first.steamId) throw new Error("Unavailable profile");
      return { ...profile(id), recent_matches: [{ ...original, rank_type: 11, rank: 12500, outcome: "win" }] };
    },
  };
  const result = await getTeamMatches(provider, { kind: "single", matchId: alias.id });
  assert.equal(result.kind, "single");
  assert.equal(result.match.id, original.id);
  assert.equal(result.availableHistories, 3);
  assert.deepEqual(calls, [
    [first.steamId, 3000],
    [second.steamId, 3000],
  ]);
  assert.deepEqual(
    result.match.stats.map((p) => [p.steam64_id, p.cs_rating_after, p.form_delta, p.form_matches]),
    [
      [first.steamId, 12500, null, undefined],
      [second.steamId, null, 0.08, 5],
    ],
  );
  const board = await getTeamMatches(provider, { kind: "leaderboards" });
  assert.equal(board.kind, "leaderboards");
  assert.deepEqual(
    board.rows().map((r) => [r.id, r.key, r.teamScore]),
    [[original.id, "matchmaking:steam-6", [13, 7]]],
  );
  assert.equal(calls.length, 2);
  assert.equal(original.stats.length, 1);
  assert.equal(alias.stats[0].form_delta, undefined);
});

test("ratings start every profile before awaiting and retain roster order across out-of-order completions", async () => {
  const releases = new Map<string, (value: PlayerProfile) => void>();
  const provider: Pick<PlayerDataProvider, "profile"> = {
    profile(id) {
      if (id === second.steamId) return Promise.reject(new Error("Unavailable"));
      return new Promise<PlayerProfile>((resolve) => releases.set(id, resolve));
    },
  };
  const pending = getRosterRatings(provider);
  const expected = players.filter((p) => p !== second).map((p) => p.steamId);
  assert.deepEqual([...releases.keys()], expected);
  for (const [id, release] of [...releases].reverse()) release(profile(id));
  const result = await pending;
  assert.equal(result.complete, false);
  assert.deepEqual(
    result.players.map((p) => p.steamId),
    expected,
  );
});
