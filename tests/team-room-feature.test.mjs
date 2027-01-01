import assert from "node:assert/strict";
import test from "node:test";
import { loadRoom } from "../src/features/team-room/room-api.ts";
import { saveRoomChange } from "../src/features/team-room/room-actions.ts";
import { readPracticeEntries } from "../src/features/team-room/room-storage.ts";
import { openingKill, predictionLeague, predictionYears } from "../src/features/team-room/predictions.ts";
import { players } from "../shared/players.ts";

const [first, second] = players;
const draft = { kind: "pick", body: "[]", ref: "2026-12-15" };

function memory(t, contents = {}, { blocked = false } = {}) {
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map(Object.entries(contents));
  const writes = [];
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem(key) {
        return data.get(key) ?? null;
      },
      setItem(key, value) {
        if (blocked) throw new Error("Storage blocked");
        data.set(key, value);
        writes.push({ key, value });
      },
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  });
  return { data, writes };
}

test("room reads keep the caller signal, use the server identity and normalize disabled payloads", async (t) => {
  const enabled = { enabled: true, id: first.steamId, items: [] };
  const responses = [enabled, null];
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(responses.shift()));
  const signal = new AbortController().signal;
  assert.deepEqual(await loadRoom(signal), enabled);
  assert.deepEqual(await loadRoom(signal), { enabled: false });
  assert.deepEqual(
    fetch.mock.calls.map((call) => call.arguments),
    [
      ["/api/team", { signal }],
      ["/api/team", { signal }],
    ],
  );
});

test("authenticated writes preserve both POST payloads and a failed write does not retry or save on-device", async (t) => {
  const storage = memory(t);
  const room = { enabled: true, id: first.steamId, items: [] };
  const responses = [Response.json(room), new Response(null, { status: 503 })];
  const fetch = t.mock.method(globalThis, "fetch", async () => responses.shift());
  assert.deepEqual(await saveRoomChange(room, [], second.steamId, draft), { room });
  await assert.rejects(saveRoomChange(room, [], second.steamId, { remove: "visible-id" }), /Room mutation failed/);
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(
    fetch.mock.calls.map(({ arguments: [url, init] }) => [url, init.method, init.headers, JSON.parse(init.body)]),
    [
      ["/api/team", "POST", { "Content-Type": "application/json" }, draft],
      [
        "/api/team",
        "POST",
        { "Content-Type": "application/json" },
        { kind: "", body: "", ref: "", remove: "visible-id" },
      ],
    ],
  );
  assert.deepEqual(storage.writes, []);
});

test("device practice preserves its UTC record and local key without a network write", async (t) => {
  const now = "2026-12-15T23:59:55.000Z";
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
  const storage = memory(t, { "nupix:predictions": JSON.stringify([null, { kind: "pick" }, "invalid"]) });
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Unexpected request");
  });
  assert.deepEqual(readPracticeEntries(), []);
  const item = {
    owner: first.steamId,
    id: draft.ref,
    ref: draft.ref,
    kind: draft.kind,
    body: draft.body,
    created: now,
  };
  assert.deepEqual(await saveRoomChange({ enabled: false }, [], first.steamId, draft), { local: [item] });
  assert.deepEqual(readPracticeEntries(), [item]);
  assert.deepEqual(storage.writes, [{ key: "nupix:predictions", value: JSON.stringify([item]) }]);
  await assert.rejects(saveRoomChange({ enabled: false }, [], first.steamId, { remove: "visible-id" }), /session/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("blocked storage leaves a practice entry unsaved and does not send it to the server", async (t) => {
  const storage = memory(t, { "nupix:predictions": "invalid json" }, { blocked: true });
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Unexpected request");
  });
  assert.deepEqual(readPracticeEntries(), []);
  await assert.rejects(saveRoomChange({ enabled: true }, [], second.steamId, draft), /Storage blocked/);
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(storage.writes, []);
});

const created = "2026-12-15T23:30:00.000Z";
const answers = ["true", first.steamId, second.steamId, "20", first.steamId, "false"];
const ticket = (player, time = created, body = JSON.stringify(answers)) => ({
  owner: player.steamId,
  kind: "pick",
  id: player.steamId + time,
  ref: time.slice(0, 10),
  body,
  created: time,
});
const game = {
  id: "public-match",
  key: "public-match",
  previousIds: ["archived-alias"],
  finishedAt: "2026-12-16T00:30:00.000Z",
  teamScore: [13, 7],
  map: "de_nuke",
  stats: [first, second].map((p) => ({
    steam64_id: p.steamId,
    name: p.name,
    total_kills: 10,
    dpr: 80,
    initial_team_number: 3,
  })),
};

test("predictions keep the UTC cutoff, calendar selection, pending picks and stable roster order on ties", () => {
  const earlier = { ...game, id: "too-early", finishedAt: "2026-12-16T00:29:59.999Z" };
  const entries = [
    ticket(second),
    ticket(first),
    ticket(first, "2025-12-15T00:00:00Z"),
    ticket(first, created, "{"),
    ticket(first, created, "[]"),
    ticket(first, created, JSON.stringify(answers.with(2, 2))),
    { ...ticket(first), kind: "vote" },
  ];
  const result = predictionLeague(entries, [game, earlier], "2026", {}, {});
  assert.deepEqual(
    result.picks.map(({ score, game }) => [score, game.id]),
    [
      [[true, true, true, true, undefined, undefined], "public-match"],
      [[true, true, true, true, undefined, undefined], "public-match"],
    ],
  );
  assert.deepEqual(
    result.table.map(({ player, points, scored }) => [player.steamId, points, scored]),
    [
      [first.steamId, 4, 4],
      [second.steamId, 4, 4],
    ],
  );
  assert.deepEqual(predictionYears(entries, created), ["2026", "2025"]);
  const pending = predictionLeague([ticket(first)], [earlier], "2026", {}, {});
  assert.equal(pending.picks[0].game, undefined);
  assert.deepEqual(pending.picks[0].score, []);
  assert.deepEqual(pending.table, []);
});

test("opening kills and alias evidence distinguish incorrect picks from incomplete evidence", () => {
  const review = {
    rounds: [
      { duels: [{ attacker: { name: "Opponent" } }, { attacker: { name: first.name.toUpperCase() + " " } }] },
      { duels: [{ attacker: { name: second.name } }] },
    ],
  };
  assert.equal(openingKill(game, review), first.steamId);
  assert.equal(openingKill(game), undefined);
  const scores = (damage) =>
    predictionLeague([ticket(first)], [game], "2026", { [game.id]: second.steamId }, { "archived-alias": damage })
      .picks[0].score;
  assert.deepEqual(scores([{ name: first.name, initialSide: "CT", teamKills: 0 }]).slice(4), [false, undefined]);
  assert.deepEqual(
    scores([first, second].map((p) => ({ name: p.name, initialSide: "CT", teamKills: 0 }))).slice(4),
    [false, true],
  );
  assert.deepEqual(scores([{ name: first.name, initialSide: "CT", teamKills: 1 }]).slice(4), [false, false]);
});

test("tickets wait for missing UTC months between the cutoff and the first available match", () => {
  const check = (missingMonths, partial = false) =>
    predictionLeague(
      [ticket(first, "2026-10-31T23:30:00Z")],
      [game],
      "2026",
      {},
      {},
      { coverage: { missingMonths, partial }, archive: [] },
    );
  for (const result of [check(["2026-11"]), check(["2026-12"]), check([], true)]) {
    assert.equal(result.picks[0].game, undefined);
    assert.deepEqual(result.table, []);
  }
  assert.equal(check(["2026-10", "2027-01"]).picks[0].game, game);
  assert.equal(check([]).table[0].points, 4);
});

test("a partial live feed preserves archived points without settling newer live-only results", () => {
  const next = { ...game, id: "later", key: "later", finishedAt: "2026-12-17T00:30:00Z" };
  const result = predictionLeague(
    [ticket(first), ticket(second, "2026-12-16T23:30:00Z")],
    [next, { ...game, teamScore: [7, 13] }],
    "2026",
    {},
    {},
    { coverage: { partial: true, missingMonths: [] }, archive: [game] },
  );
  assert.equal(result.picks[0].game, game);
  assert.equal(result.picks[1].game, undefined);
  assert.deepEqual(
    result.table.map((row) => row.points),
    [4],
  );
});

test("a time correction in partial history cannot move an archived ticket across its cutoff", () => {
  const early = { ...game, finishedAt: "2026-12-16T00:29:59Z" };
  const later = { ...game, key: "later", id: "later", finishedAt: "2026-12-17T00:30:00Z" };
  for (const archive of [[early], [early, later], [later]]) {
    const result = predictionLeague(
      [ticket(first)],
      [game, later],
      "2026",
      {},
      {},
      { coverage: { partial: true, missingMonths: [] }, archive },
    );
    assert.equal(result.picks[0].game, undefined);
    assert.deepEqual(result.table, []);
  }
});
import { readPracticeVotes, writePracticeVote } from "../src/features/team-room/room-storage.ts";
test("practice ballots do not share storage with predictions and preserve other owners", () => {
  const data = new Map([["nupix:predictions", "[]"]]);
  const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  writePracticeVote("a", "mvp:m", "x", store);
  writePracticeVote("b", "mvp:m", "y", store);
  writePracticeVote("b", "mvp:m", undefined, store);
  assert.deepEqual(
    readPracticeVotes(store).map((i) => i.owner),
    ["a"],
  );
  assert.equal(data.get("nupix:predictions"), "[]");
  assert.throws(
    () =>
      writePracticeVote("a", "mvp:m", "y", {
        ...store,
        setItem() {
          throw new Error("quota");
        },
      }),
    /quota/,
  );
});
