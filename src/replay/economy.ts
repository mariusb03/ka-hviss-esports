import type { DemoReader, EntityMode, Player } from "cs2parser/browser";
import type { Combatant, RoundEconomy, RoundGear, RoundPlayer } from "./review.ts";

type Reader = DemoReader<typeof EntityMode.GAMEPLAY>;
type Participant = (player: Player | null | undefined) => Combatant | null;
const moneyProperty = "CCSPlayerController.CCSPlayerController_InGameMoneyServices.";
const ruleProperty = "CCSGameRulesProxy.CCSGameRules.";

function playerGear(player: Player) {
  const items = new Map<string, number>();
  for (const item of player.inventory?.items ?? []) {
    const name = item.name.replace(/^weapon_/, "");
    if (name.includes("knife") || name === "c4") continue;
    items.set(name, (items.get(name) ?? 0) + item.quantity);
  }
  if (player.armor > 0) items.set(player.pawn?.hasHelmet ? "vesthelm" : "vest", 1);
  if (player.hasDefuser) items.set("defuser", 1);
  return items;
}

const list = (items: Map<string, number>): RoundGear[] => Array.from(items, ([name, count]) => ({ name, count }));
const side = (value: number | undefined) => (value === 2 ? "T" : value === 3 ? "CT" : undefined);

export function captureEconomy(parser: Reader, participant: Participant) {
  type Entry = {
    row: RoundPlayer;
    gear?: Map<string, number>;
    recorded: Map<string, number>;
    inferred: Map<string, number>;
  };
  type Snapshot = {
    entries: Map<string, Entry>;
    score?: number[];
    winner?: Combatant["side"];
    live: boolean;
    closed: boolean;
  };
  const rounds = new Map<number, Snapshot>();
  let active: { number: number; round: Snapshot } | undefined;

  function getRound(number: number) {
    let round = rounds.get(number);
    if (!round) {
      round = { entries: new Map(), live: false, closed: false };
      rounds.set(number, round);
    }
    return round;
  }

  function getEntry(round: Snapshot, player: Player | null | undefined) {
    const info = participant(player);
    if (!info || !player) return;
    const key = `${info.id}:${info.side}`;
    let entry = round.entries.get(key);
    if (!entry) {
      entry = {
        row: { name: info.name, side: info.side, kills: 0, deaths: 0, assists: 0, buys: [] },
        recorded: new Map(),
        inferred: new Map(),
      };
      round.entries.set(key, entry);
    }
    return entry;
  }

  function capturePlayers(round: Snapshot, markLive = false) {
    for (const player of parser.playerControllers) {
      if (!player.isConnected) continue;
      const entry = getEntry(round, player);
      if (!entry) continue;
      const props = player.entity?.properties;
      const cash = props?.[`${moneyProperty}m_iAccount`];
      const spent = props?.[`${moneyProperty}m_iCashSpentThisRound`];
      const gear = playerGear(player);
      const { row } = entry;
      row.openingCash ??= props?.[`${moneyProperty}m_iStartAccount`] ?? cash;
      if (spent !== undefined) {
        if (entry.gear && spent > (row.spent ?? 0)) {
          for (const [name, count] of gear) {
            const added = count - (entry.gear.get(name) ?? 0);
            if (added > 0) entry.inferred.set(name, (entry.inferred.get(name) ?? 0) + added);
          }
        }
        row.spent = spent;
      }
      if (markLive) {
        row.cashAtLive = cash;
        row.loadout = list(gear);
      }
      entry.gear = gear;
    }
  }

  function scores() {
    return [2, 3].map((team) => parser.teams.find((item) => item.teamNumber === team)?.score ?? 0);
  }

  function finish(number: number, round: Snapshot) {
    const props = parser.gameRules?.entity?.properties;
    round.winner ??=
      side(props?.[`${ruleProperty}m_iRoundEndWinnerTeam`]) ?? side(props?.[`${ruleProperty}m_iRoundWinStatus`]);
    if (!round.winner && round.score) {
      const after = scores();
      const delta = after.map((score, index) => score - round.score![index]);
      if (delta[0] === 1 && delta[1] === 0) round.winner = "T";
      if (delta[1] === 1 && delta[0] === 0) round.winner = "CT";
    }
    if (parser.gameRules?.roundsPlayed === number) round.closed = true;
  }

  parser.on("tickend", () => {
    const rules = parser.gameRules;
    if (!rules || rules.isWarmup) return;
    const number = rules.roundsPlayed + 1;
    if (active && number > active.number) {
      finish(active.number, active.round);
      active = undefined;
    }
    const round = rounds.get(number) ?? (rules.isFreezePeriod ? getRound(number) : undefined);
    if (round && !round.closed) capturePlayers(round);
  });

  parser.gameEvents.on("round_freeze_end", () => {
    const rules = parser.gameRules;
    if (!rules || rules.isWarmup) return;
    const number = rules.roundsPlayed + 1;
    let round = getRound(number);
    if (round.live || round.closed) {
      rounds.delete(number);
      round = getRound(number);
    }
    round.live = true;
    round.score = scores();
    active = { number, round };
    capturePlayers(round, true);
  });

  parser.gameEvents.on("round_end", (event) => {
    if (active) active.round.winner = side(event.winner);
  });

  parser.gameEvents.on("item_purchase", (event) => {
    const rules = parser.gameRules;
    if (!rules || rules.isWarmup || !event.weapon) return;
    const round = getRound(rules.roundsPlayed + 1);
    const entry = getEntry(round, event.player);
    const item = event.weapon.replace(/^weapon_/, "");
    if (entry && !round.closed) entry.recorded.set(item, (entry.recorded.get(item) ?? 0) + 1);
  });

  parser.gameEvents.on("player_death", (event) => {
    const rules = parser.gameRules;
    if (!active || !rules || rules.isWarmup || rules.roundsPlayed + 1 !== active.number) return;
    const victim = getEntry(active.round, event.player);
    const attacker = getEntry(active.round, event.attackerPlayer);
    if (!victim) return;
    victim.row.deaths++;
    if (!attacker || victim.row.side === attacker.row.side) return;
    attacker.row.kills++;
    const assister = getEntry(active.round, event.assisterPlayer);
    if (assister && assister !== attacker && assister.row.side === attacker.row.side) assister.row.assists++;
  });

  return (number: number): RoundEconomy | undefined => {
    const round = rounds.get(number);
    if (!round?.entries.size) return;
    return {
      winner: round.winner,
      players: Array.from(round.entries.values(), ({ row, recorded, inferred }) => ({
        ...row,
        buys: list(recorded.size ? recorded : inferred),
        buySource: recorded.size ? "recorded" : inferred.size ? "inferred" : undefined,
      })),
    };
  };
}
