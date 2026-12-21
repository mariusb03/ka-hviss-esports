import test from "node:test";
import assert from "node:assert/strict";
import { comparisonSample, comparableAxes } from "../src/data/comparison-sample.ts";
import { players } from "../src/data/players.ts";
const [a, b] = players.map((p) => p.steamId);
const games = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  finishedAt: new Date(1e12 + i * 60000).toISOString(),
  map: i === 9 ? "de_mirage" : "de_nuke",
  stats: [
    {
      steam64_id: a,
      name: "A",
      initial_team_number: 2,
      dpr: i,
      total_kills: 0,
      flash_assist: 0,
      mvps: i < 2 ? 1 : null,
    },
    ...(i === 8
      ? []
      : [
          {
            steam64_id: b,
            name: "B",
            initial_team_number: i === 7 ? 3 : 2,
            dpr: 10,
            total_kills: 10,
            flash_assist: 0,
            mvps: 1,
          },
        ]),
  ],
}));
test("filter appearances before limiting, distinguish absent and opposing players, preserve side denominators", () => {
  const index = { 6: [{ name: "A", initialSide: "T", sides: { CT: [2, 4], T: [3, 7] } }] };
  const sample = comparisonSample(games, a, b, "de_nuke", "together", 5, index);
  assert.equal(sample.count, 5);
  assert.equal(sample.axis[0].value, 4);
  assert.deepEqual(sample.ct, [2, 4]);
  assert.deepEqual(sample.t, [3, 7]);
  assert.equal(comparisonSample(games, a, b, "", "without", 5, index).count, 1);
  assert.equal(comparisonSample(games, b, a, "", "without", 5, index).count, 0);
});
test("retain genuine zeros, omit both-zero and insufficient axes, never invent a missing rating", () => {
  const pair = [
    comparisonSample(games, a, b, "", "all", 50, {}),
    comparisonSample(games, b, a, "", "all", 50, {}),
  ];
  assert.deepEqual(comparableAxes(pair), [
    { label: "ADR", values: [0.45, 1] },
    { label: "Kills", values: [0, 1] },
  ]);
  assert.equal(pair[0].low, undefined);
  assert.deepEqual(pair[0].axis[4], { count: 0, value: undefined });
});
