import assert from "node:assert/strict";
import test from "node:test";
import { decodeLibraryItem, encodeLibraryItem, readLibraryItem } from "../src/data/team-library.ts";
import {
  situations,
  debriefMoments,
  roundEvidence,
  roundInsights,
  roundMomentLink,
} from "../src/replay/round-insights.ts";

const matchId = "6c9e5f8d-c9c8-4da8-94ec-ddff8cc2173c";
const id = "bcfd001b-c45a-418c-b3d1-e1660a8b76dd";
const point = { matchId, map: "de_anubis", round: 4, ms: 12_345 };

test("turning points rank unique rounds by evidence and resolve ties chronologically", () => {
  const moments = [
    { round: 6, priority: 7 },
    { round: 3, priority: 7 },
    { round: 2, priority: 1 },
    { round: 8, priority: 10 },
    { round: 8, priority: 8 },
  ];
  assert.deepEqual(
    debriefMoments(moments, 3).map((m) => m.round),
    [8, 3, 6],
  );
  assert.deepEqual(debriefMoments([], 3), []);
});

function recordedRound(winner, events, number = 4) {
  const players = Array.from({ length: 10 }, (_, index) => ({
    name: `Player ${index + 1}`,
    side: index < 5 ? "T" : "CT",
  }));
  const deaths = events.map(([attacker, victim], i) => ({
    attacker,
    victim,
    seconds: (i + 1) * 5,
    weapon: "ak47",
  }));
  const starting = players.map((_, index) => [index, 0, 0, 0]);
  const final = starting.filter(([index]) => !deaths.some((death) => death.victim === index));
  return {
    number,
    duels: [],
    motion: {
      players,
      deaths,
      frames: [
        [0, ...starting],
        [events.length * 5000 + 100, ...final],
      ],
    },
    economy: {
      winner,
      players: players.map((player, index) => ({
        ...player,
        loadout: [{ name: index < 5 ? "glock" : "m4a1", count: 1 }],
        kills: 0,
        assists: 0,
        deaths: 0,
        buys: [],
      })),
    },
  };
}

test("review links to the biggest lost lead and keeps side-specific opportunity counts", () => {
  const round = recordedRound("CT", [
    [0, 5],
    [0, 6],
    [7, 0],
    [7, 1],
    [7, 2],
    [8, 3],
    [9, 4],
  ]);
  const evidence = roundEvidence(round);
  assert.deepEqual(evidence.advantage.T, { own: 5, other: 3, ms: 10000 });
  const analysis = roundInsights([evidence], [{ number: 4, side: "T", winner: "opponent" }]);
  assert.deepEqual(analysis.bySide.T.opener, { wins: 0, rounds: 1 });
  assert.deepEqual(analysis.bySide.T.advantage, { wins: 0, rounds: 1 });
  assert.deepEqual(analysis.bySide.T.lowBuy, { wins: 0, rounds: 1 });
  assert.deepEqual(analysis.bySide.CT.opener, { wins: 0, rounds: 0 });
  const [moment] = debriefMoments(analysis.moments);
  assert.equal(moment.title, "Lost a 5v3");
  assert.equal(roundMomentLink(matchId, moment.round, moment.ms), `#review-${matchId}/rounds/4?at=10000`);
});

test("recorded won clutches and low-buy upsets count, while incomplete tracks do not invent advantages", () => {
  const round = recordedRound("T", [
    [0, 5],
    [0, 6],
    [7, 1],
    [7, 2],
    [7, 3],
    [8, 4],
    [0, 7],
    [0, 8],
    [0, 9],
  ]);
  const evidence = roundEvidence(round);
  assert.deepEqual(evidence.clutch, { opponents: 3, name: "Player 1", ms: 30000 });
  const analysis = roundInsights([evidence], [{ number: 4, side: "T", winner: "main" }]);
  assert.equal(analysis.bySide.T.lowBuy.wins, 1);
  assert.ok(analysis.moments.some((item) => item.title === "Won a 1v3"));
  assert.ok(analysis.moments.some((item) => item.title === "Low-buy upset"));
  assert.equal(debriefMoments(analysis.moments).length, 1);
  round.motion.frames[1] = [44000, [0, 0, 0, 0]];
  const incomplete = roundEvidence(round);
  assert.equal(incomplete.advantage, undefined);
  assert.equal(incomplete.clutch, undefined);
  assert.equal(roundInsights([evidence], [{ number: 4, side: "T" }]).bySide.T.opener.rounds, 0);
});

test("an older review can count a recorded opposing-player opener without an alive track", () => {
  const attacker = { id: "a", name: "Tester", side: "CT" };
  const victim = { id: "b", name: "Opponent", side: "T" };
  const evidence = roundEvidence({
    number: 1,
    duels: [
      { attacker, victim, weapon: "planted_c4", seconds: 1 },
      { attacker, victim, weapon: "m4a1", seconds: 15.4 },
    ],
  });
  assert.deepEqual(evidence.opening, { side: "CT", ms: 15400 });
  assert.equal(evidence.advantage, undefined);
});

test("shared team items preserve Unicode, timestamps and ordered clips and reject unsafe data", () => {
  const note = { id, point, kind: "note", text: "Vent på Nøkken 🧠" };
  assert.deepEqual(decodeLibraryItem(encodeLibraryItem(note)), note);
  const collection = {
    id,
    kind: "collection",
    title: "December",
    clips: [
      { matchId, key: "9-70000" },
      { matchId: id, key: "4-12000-1" },
    ],
  };
  assert.deepEqual(decodeLibraryItem(encodeLibraryItem(collection)), collection);
  assert.equal(readLibraryItem({ ...note, point: { ...point, ms: -1 } }), undefined);
  assert.equal(readLibraryItem({ ...collection, clips: [{ matchId, key: "../outside" }] }), undefined);
  assert.equal(decodeLibraryItem(`${encodeLibraryItem(note)}!`), undefined);
  assert.equal(decodeLibraryItem(encodeLibraryItem({ ...note, text: "" })), undefined);
});

test("round situations distinguish plant side, equipment, missing cash and a lost opener", () => {
  const round = recordedRound("CT", [[5, 0]]);
  round.motion.bomb = { ms: 30000, at: [1, 2, 3] };
  for (const player of round.economy.players)
    Object.assign(player, { openingCash: 2000, spent: 1600, cashAtLive: 400 });
  const evidence = roundEvidence(round);
  assert.deepEqual(situations(evidence, "CT"), ["antiEco", "retake"]);
  assert.deepEqual(situations(evidence, "T"), ["force", "plant", "recovery"]);
  delete round.economy.players[0].cashAtLive;
  assert.equal(roundEvidence(round).force, undefined);
  delete round.motion.bomb;
  for (const player of round.economy.players) {
    player.openingCash = 800;
    player.loadout = [];
  }
  assert.deepEqual(situations(roundEvidence(round), "CT"), ["pistol"]);
  round.economy.players.pop();
  assert.deepEqual(situations(roundEvidence(round), "CT"), []);
});
