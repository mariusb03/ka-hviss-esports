import { normalizeDemoName, type Motion, type RoundEconomy, type RoundPlayer } from "../../replay/review.ts";
import { roundDuration } from "../../replay/playback.ts";

type Side = "CT" | "T";
export type OddsContext = { side: Side; win?: number; loss?: number; prior?: number; neutral?: boolean };

const mainGear = new Set("ak47 m4a1 m4a1_silencer aug sg556 awp scar20 g3sg1".split(" "));
const lightGear = new Set(
  "mac10 mp9 mp7 mp5sd ump45 bizon p90 galilar famas ssg08 nova xm1014 mag7 sawedoff negev m249".split(" "),
);
const upgraded = new Set("deagle p250 fiveseven tec9 cz75a revolver elite".split(" "));

// Bounded opening strength. Cash spent is a small secondary signal because
// carried gear and teammate drops can make a low-spend player fully equipped.
function opening(player: RoundPlayer) {
  const gear = new Set(player.loadout?.filter((g) => g.count > 0).map((g) => g.name));
  const has = (group: Set<string>) => [...gear].some((g) => group.has(g));
  const primary = has(mainGear) ? 1 : has(lightGear) ? 0.65 : has(upgraded) ? 0.25 : 0;
  const armor = gear.has("vesthelm") ? 0.24 : gear.has("vest") ? 0.18 : 0;
  const utility = ["flashbang", "smokegrenade", "molotov", "incgrenade", "hegrenade"].filter((n) =>
    gear.has(n),
  ).length;
  const spend =
    player.openingCash != null && player.cashAtLive != null
      ? Math.max(0, player.openingCash - player.cashAtLive)
      : undefined;
  return {
    kit: gear.has("defuser"),
    gear: gear.size ? primary + armor + Math.min(3, utility) * 0.05 : undefined,
    spend,
  };
}

export function liveOdds(motion: Motion, economy?: RoundEconomy, context?: OddsContext) {
  const side = context?.side ?? "CT";
  const end = roundDuration(motion);
  const roster = motion.players;
  if (!end || roster.length !== 10 || roster.filter((p) => p.side === "CT").length !== 5) return null;
  const rows = roster.map((p) => {
    const matches = economy?.players.filter(
      (q) => q.side === p.side && normalizeDemoName(q.name) === normalizeDemoName(p.name),
    );
    return matches?.length === 1 ? matches[0] : undefined;
  });
  const unique = new Set(rows).size === 10;
  const info = rows.map((p) => p && opening(p));
  const gear = unique && info.every((p) => p?.gear != null);
  const cash = unique && info.every((p) => p?.spend != null);
  const ids = roster.map((_, id) => id);
  const alive = new Set(ids);
  const bomb = motion.bomb;
  const times = new Set([0, end]);
  const deaths = new Map<number, number[]>();
  for (const d of motion.deaths) {
    const at = Math.ceil(d.seconds * 1000);
    if (!roster[d.victim] || at < 0 || !Number.isFinite(at)) continue;
    times.add(at);
    deaths.set(at, [...(deaths.get(at) ?? []), d.victim]);
  }
  if (bomb) {
    times.add(bomb.ms);
    if (bomb.result) times.add(bomb.result.ms);
    for (let t = bomb.ms + 1000; t < Math.min(end, bomb.ms + 40000); t += 1000) times.add(t);
  }
  const prior = Math.max(0.01, Math.min(0.99, context?.prior ?? 0.5));
  const baseline = Math.log(prior / (1 - prior)) * (side === "CT" ? 1 : -1);
  let last: number | undefined;
  let resolved: Side | undefined;
  const points = [];
  for (const ms of [...times].sort((a, b) => a - b)) {
    if (resolved) break;
    const labels: string[] = [];
    for (const id of deaths.get(ms) ?? []) if (alive.delete(id)) labels.push(roster[id].name + " out");
    const team = (s: Side) => [...alive].filter((id) => roster[id].side === s);
    const ct = team("CT"),
      t = team("T");
    const planted = bomb && ms >= bomb.ms;
    if (bomb?.ms === ms) labels.push("Plant " + (bomb.site ?? ""));
    const result = bomb?.result?.ms === ms ? bomb.result.kind : undefined;
    if (result) labels.push(result === "defused" ? "Defused" : "Exploded");
    const elapsed = planted ? (ms - bomb.ms) / 1000 : 0;
    const kit = gear && ct.some((id) => info[id]?.kit);
    const strength = (players: number[]) =>
      players.reduce(
        (v, i) =>
          v +
          (gear ? info[i]!.gear! * 0.21 : 0) +
          (cash ? Math.min(1, info[i]!.spend! / 4500) * (gear ? 0.055 : 0.24) : 0),
        0,
      ) / Math.max(1, players.length);
    const gearEdge = (strength(ct) - strength(t)) * Math.min(5, ct.length, t.length);
    const pressure = planted ? 1.05 + 2.6 * (Math.min(40, elapsed) / 40) ** 3 - (kit ? 0.23 : 0) : 0;
    const logit = baseline + 0.82 * (ct.length - t.length) + gearEdge - pressure;
    resolved = result
      ? result === "defused"
        ? "CT"
        : "T"
      : !ct.length && (planted || t.length)
        ? "T"
        : !t.length && !planted && ct.length
          ? "CT"
          : undefined;
    const confirmed = ms === end && !resolved && economy?.winner;
    if (confirmed) {
      resolved = confirmed;
      labels.push("Round result");
    }
    const chance = resolved ? Number(side === resolved) : 1 / (1 + Math.exp((side === "CT" ? -1 : 1) * logit));
    const round = Math.round(chance * 100);
    const match =
      context?.win != null && context.loss != null
        ? Math.round(10 * (chance * context.win + (1 - chance) * context.loss)) / 10
        : undefined;
    points.push({
      ms,
      round,
      match,
      change: round - (last ?? round),
      ct: ct.length,
      t: t.length,
      planted,
      kit,
      label: labels.join(" · ") || (ms === 0 ? "Opening buy" : planted ? "Bomb timer" : "Round end"),
      event: labels.length > 0 && !confirmed,
      confirmed: !!confirmed,
    });
    last = round;
  }
  const spent = (s: Side) =>
    cash ? ids.reduce((n, i) => n + (roster[i].side === s ? info[i]!.spend! : 0), 0) : undefined;
  return { points, gear, ctSpent: spent("CT"), tSpent: spent("T"), side, end };
}
