import assert from "node:assert/strict";
import { test } from "node:test";
import { matchQuery, parseMatchId, sendMatchResponse } from "../server/http/matches.ts";
import { players } from "../shared/players.ts";

const header = "Vercel-CDN-Cache-Control";
const shortCache = "s-maxage=30";
const fullCache = "s-maxage=180, stale-while-revalidate=60";
const matchId = "08ef8491-0c95-4cbb-8ab8-538a38ccc111";
const match = {
  id: matchId,
  finished_at: "2026-11-20T12:00:00Z",
  data_source: "matchmaking",
  map_name: "de_train",
  team_scores: [],
  stats: [],
};

function response() {
  const calls = [];
  return {
    calls,
    setHeader(name, value) {
      calls.push(["header", name, value]);
    },
    status(code) {
      calls.push(["status", code]);
      return this;
    },
    json(body) {
      calls.push(["json", body]);
      return this;
    },
  };
}

test("match ID parsing distinguishes absent and invalid IDs and normalizes valid IDs", () => {
  assert.equal(parseMatchId(undefined), undefined);
  for (const value of ["", "invalid", " " + matchId, [matchId, matchId]]) {
    assert.equal(parseMatchId(value), null);
  }
  const id = parseMatchId(matchId.toUpperCase());
  assert.equal(id, matchId);
  assert.deepEqual(matchQuery({ scope: "leaderboards", limit: "18" }, id), {
    kind: "single",
    matchId,
  });
});

test("feed parsing uses literal strings for scope and the extended limit", () => {
  assert.deepEqual(matchQuery({ scope: "leaderboards", limit: "18" }), { kind: "leaderboards" });
  assert.deepEqual(matchQuery({ limit: "18" }), { kind: "recent", limit: 18 });
  for (const query of [undefined, {}, { limit: "018" }, { scope: ["leaderboards"], limit: ["18"] }]) {
    assert.deepEqual(matchQuery(query), { kind: "recent", limit: 9 });
  }
});

test("match outcome mapping keeps the three errors distinct and uncached", () => {
  for (const [kind, status, error] of [
    ["histories-unavailable", 502, "Could not fetch matches from Leetify"],
    ["unknown-match", 404, "Match not found in the available history"],
    ["ineligible-match", 404, "Team match not found"],
  ]) {
    const reply = response();
    assert.equal(sendMatchResponse(reply, { kind }), reply);
    assert.deepEqual(reply.calls, [
      ["header", header, "no-store"],
      ["header", "CDN-Cache-Control", "no-store"],
      ["header", "Cache-Control", "no-store"],
      ["status", status],
      ["json", { error }],
    ]);
  }
});

test("cache policy uses history completeness for nonempty recent and single results", () => {
  const empty = response();
  sendMatchResponse(empty, {
    kind: "recent",
    matches: [],
    profilesComplete: true,
    availableHistories: players.length,
  });
  assert.deepEqual(empty.calls, [
    ["status", 200],
    ["json", []],
  ]);

  for (const [availableHistories, cache] of [
    [1, shortCache],
    [players.length, fullCache],
  ]) {
    const single = response();
    sendMatchResponse(single, { kind: "single", match, profilesComplete: true, availableHistories });
    assert.deepEqual(single.calls, [
      ...(cache === shortCache ? [["header", "X-Nupix-Partial", "1"]] : []),
      ["header", header, cache],
      ["status", 200],
      ["json", match],
    ]);

    const recent = response();
    sendMatchResponse(recent, { kind: "recent", matches: [match], profilesComplete: true, availableHistories });
    assert.deepEqual(recent.calls, [
      ...(cache === shortCache ? [["header", "X-Nupix-Partial", "1"]] : []),
      ["header", header, cache],
      ["status", 200],
      ["json", [match]],
    ]);
  }
});

test("leaderboard mapping projects before setting cache headers or status", () => {
  for (const rows of [
    [],
    [
      {
        id: matchId,
        key: matchId,
        finishedAt: match.finished_at,
        mode: match.data_source,
        map: match.map_name,
        teamScore: undefined,
        stats: [],
      },
    ],
  ]) {
    const reply = response();
    sendMatchResponse(reply, {
      kind: "leaderboards",
      availableHistories: players.length,
      count: rows.length,
      rows() {
        reply.calls.push(["project"]);
        return rows;
      },
    });
    const headers = rows.length ? [["header", header, fullCache]] : [];
    assert.deepEqual(reply.calls, [["project"], ...headers, ["status", 200], ["json", rows]]);
  }
});

test("partial leaderboard coverage is explicit even when there are no eligible rows", () => {
  for (const rows of [[], [{ id: matchId }]]) {
    const reply = response();
    sendMatchResponse(reply, {
      kind: "leaderboards",
      availableHistories: 1,
      count: rows.length,
      rows: () => rows,
    });
    assert.deepEqual(reply.calls, [
      ["header", "X-Nupix-History", "partial"],
      ...(rows.length ? [["header", header, shortCache]] : []),
      ["status", 200],
      ["json", rows],
    ]);
  }
});
