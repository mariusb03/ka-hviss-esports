import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { captureEconomy } from "../src/replay/economy.ts";

test("economy records the opening and live wallet, distinguishes added gear from buys, and closes on the result", () => {
  const rules = { roundsPlayed: 0, isWarmup: false, isFreezePeriod: true, entity: { properties: {} } };
  const teams = [
    { teamNumber: 2, score: 0 },
    { teamNumber: 3, score: 0 },
  ];
  const money = "CCSPlayerController.CCSPlayerController_InGameMoneyServices.";
  const player = (name, side, weapon) => ({
    name,
    side,
    isConnected: true,
    armor: 0,
    inventory: { items: [{ name: weapon, quantity: 1 }] },
    entity: {
      properties: {
        [money + "m_iAccount"]: 800,
        [money + "m_iStartAccount"]: 800,
        [money + "m_iCashSpentThisRound"]: 0,
      },
    },
  });
  const t = player("Entry", "T", "glock");
  const ct = player("Anchor", "CT", "usp_silencer");
  const parser = new EventEmitter();
  Object.assign(parser, { gameRules: rules, teams, playerControllers: [t, ct], gameEvents: new EventEmitter() });
  const economy = captureEconomy(parser, (p) => (p ? { id: p.name, name: p.name, side: p.side } : null));
  parser.emit("tickend");
  t.inventory.items.push({ name: "p250", quantity: 1 });
  t.entity.properties[money + "m_iCashSpentThisRound"] = 300;
  t.entity.properties[money + "m_iAccount"] = 500;
  ct.inventory.items.push({ name: "p250", quantity: 1 });
  parser.emit("tickend");
  parser.gameEvents.emit("round_freeze_end");
  parser.gameEvents.emit("player_death", { player: ct, attackerPlayer: t });
  parser.gameEvents.emit("round_end", { winner: 2 });
  rules.roundsPlayed = 1;
  teams[0].score = 1;
  t.entity.properties[money + "m_iAccount"] = 3750;
  parser.emit("tickend");

  const result = economy(1);
  assert.equal(result.winner, "T");
  assert.equal(result.players[0].kills, 1);
  assert.equal(result.players[0].cashAtLive, 500);
  assert.equal(result.players[0].openingCash, 800);
  assert.equal(result.players[0].spent, 300);
  assert.deepEqual(result.players[0].buys, [{ name: "p250", count: 1 }]);
  assert.equal(result.players[0].buySource, "inferred");
  assert.equal(result.players[1].deaths, 1);
  assert.deepEqual(result.players[1].buys, []);
  assert.ok(result.players[1].loadout.some((item) => item.name === "p250"));
});
