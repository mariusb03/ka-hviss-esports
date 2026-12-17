import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupReplayRow } from "../src/data/extra-match-stats.ts";
import { summarizeReplayCompetition } from "../src/replay/competition.ts";

const names = ["Luna", "Echo", "Aero", "Moss"];
function round(sides, frags, winner) {
  return {
    economy: { winner },
    motion: {
      players: sides.map((side, i) => ({ name: names[i], side })),
      frames: [[0, ...sides.map((_, i) => [i, 0, 0, 0])]],
      deaths: frags.map(([attacker, victim], i) => ({
        attacker,
        victim,
        seconds: i + 1,
        weapon: attacker === undefined ? "world" : "ak47",
      })),
    },
  };
}

test("only the first enemy kill scores an opener, and solo wins count through halftime", () => {
  const rounds = [
    round(
      ["CT", "CT", "T", "T"],
      [
        [undefined, 1],
        [0, 3],
        [0, 2],
      ],
      "CT",
    ),
    round(
      ["T", "T", "CT", "CT"],
      [
        [2, 1],
        [0, 2],
      ],
      "T",
    ),
  ];
  const stats = summarizeReplayCompetition(rounds);
  assert.deepEqual(
    stats.map(({ name, initialSide, openingWins, openingLosses, clutchWins }) => [
      name,
      initialSide,
      openingWins,
      openingLosses,
      clutchWins,
    ]),
    [
      ["Luna", "CT", 1, 0, 2],
      ["Echo", "CT", 0, 1, 0],
      ["Aero", "T", 1, 0, 0],
      ["Moss", "T", 0, 1, 0],
    ],
  );
  assert.equal(lookupReplayRow({ name: "LUNA", initial_team_number: 3 }, stats).clutchWins, 2);
});

test("team kills and objective deaths do not score opening duels or manufacture clutch wins", () => {
  const ordinary = round(
    ["CT", "CT", "T"],
    [
      [0, 2],
      [0, 1],
    ],
    "CT",
  );
  assert.deepEqual(
    summarizeReplayCompetition([ordinary]).map((p) => [p.openingWins, p.openingLosses, p.clutchWins]),
    [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
    ],
  );

  const objective = round(["CT", "T"], [[1, 0]], "T");
  objective.motion.deaths[0].weapon = "planted_c4";
  assert.deepEqual(
    summarizeReplayCompetition([objective]).map((p) => [p.openingWins, p.openingLosses, p.clutchWins]),
    [
      [0, 0, 0],
      [0, 0, 1],
    ],
  );
});

test("an incomplete demo stays unavailable while players with no qualifying events get zero", () => {
  const complete = round(["CT", "CT", "T", "T"], [], "CT");
  assert.equal(summarizeReplayCompetition([complete])[0].clutchWins, 0);
  assert.equal(summarizeReplayCompetition([complete, {}]), undefined);
  assert.equal(summarizeReplayCompetition([]), undefined);
  complete.motion.frames.push([1000, [0, 0, 0, 0]]);
  assert.equal(summarizeReplayCompetition([complete]), undefined);
  const ambiguous = round(["CT", "T", "CT"], [[0, 1]], "CT");
  ambiguous.motion.players[1].name = "luna";
  assert.deepEqual(
    summarizeReplayCompetition([ambiguous]).map((p) => p.name),
    ["Aero"],
  );
});
test("optional health samples and economy give evidence without guessing missing history", () => {
  const game = round(["CT", "T"], [[0, 1]], "CT");
  game.motion.health = [
    [0, 0, 100],
    [900, 0, 1],
  ];
  game.economy.players = [{ name: "Luna", side: "CT", spent: 2000 }];
  const [winner, loser] = summarizeReplayCompetition([game]);
  assert.equal(winner.spendKills, 1);
  assert.equal(winner.spent, 2000);
  assert.equal(loser.oneHpLosses, 1);
  delete game.motion.health;
  assert.equal(summarizeReplayCompetition([game])[1].oneHpLosses, undefined);
});

test("KAST credits a traded death once and excludes missing round data", () => {
  const game = round(
    ["CT", "CT", "T", "T"],
    [
      [2, 0],
      [1, 2],
      [3, 1],
    ],
    "T",
  );
  game.economy.players = game.motion.players.map((p) => ({ ...p, kills: 0, deaths: 0, assists: 0 }));
  const luna = () => summarizeReplayCompetition([game]).find((p) => p.name === "Luna").kast;
  assert.deepEqual(luna(), { credited: 1, rounds: 1 });
  game.motion.deaths[1].seconds = 7;
  game.motion.deaths[2].seconds = 8;
  assert.equal(luna().credited, 0);
  game.economy.players[0].assists = 1;
  assert.equal(luna().credited, 1);
  game.economy.players.shift();
  assert.equal(luna(), undefined);
});

test("chemistry counts only living players' trade chances and follows side switches", () => {
  const game = round(
    ["CT", "CT", "T", "T"],
    [
      [2, 0],
      [1, 2],
      [1, 3],
    ],
    "CT",
  );
  const other = round(
    ["T", "T", "CT", "CT"],
    [
      [2, 0],
      [3, 1],
    ],
    "CT",
  );
  const stats = summarizeReplayCompetition([game, other]);
  const echo = stats.find((p) => p.name === "Echo");
  assert.deepEqual(echo.exchanges, [{ victim: "Luna", chances: 2, avenged: 1 }]);
  assert.deepEqual(echo.sides, { CT: [1, 1], T: [0, 1] });
  assert.equal(echo.attempts, 2);
  assert.deepEqual(echo.swings, [1]);
  assert.equal(stats.find((p) => p.name === "Luna").exchanges, undefined);
});
test("player review keeps sides and excludes blind trades, world deaths and missing HP evidence", () => {
  const a = round(
    ["CT", "CT", "T", "T"],
    [
      [2, 0],
      [1, 2],
    ],
    "CT",
  );
  a.number = 4;
  a.motion.frames.push([2000, [1, 0, 0, 0], [3, 0, 0, 0]]);
  a.motion.health = [
    [0, 0, 100],
    [0, 1, 100],
    [500, 0, 74],
    [1000, 0, 5],
  ];
  const b = round(
    ["T", "T", "CT", "CT"],
    [
      [2, 0],
      [undefined, 1],
    ],
    "CT",
  );
  b.number = 13;
  const stats = summarizeReplayCompetition([a, b]);
  assert.deepEqual(stats[0].review, {
    roundCount: 2,
    survived: 0,
    enemyDeaths: 2,
    untraded: [[13, 1000]],
    early: { rounds: 1, total: 26, worst: { round: 4, ms: 500, hp: 26 } },
  });
  assert.deepEqual(stats[1].review, {
    roundCount: 2,
    survived: 1,
    enemyDeaths: 0,
    untraded: [],
    early: { rounds: 1, total: 0 },
  });
  assert.equal(stats[2].review.early, undefined);
});
