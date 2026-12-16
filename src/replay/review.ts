export const tradeWindowSeconds = 5;

export const normalizeDemoName = (name: string) => name.normalize("NFKC").trim().toLowerCase();

export type Combatant = { id: string; name: string; side: "CT" | "T" };
export type Duel = {
  seconds: number;
  attacker: Combatant;
  victim: Combatant;
  weapon: string;
  headshot?: boolean;
  style?: "one-tap" | "no-scope" | "through-smoke" | "wallbang" | "knife" | "grenade";
  tradedVictim?: string;
  delay?: number;
};
export type Position = [x: number, y: number, z: number];
export type Frame = [ms: number, ...positions: [player: number, ...at: Position][]];
export type ReplayDeath = { seconds: number; victim: number; attacker?: number; weapon: string; at?: Position };
export type UtilityKind = "he" | "flash" | "smoke" | "fire" | "decoy";
export type UtilityEffect = { kind: UtilityKind; ms: number; end?: number; at: Position };
export type Projectile = { kind: UtilityKind; points: [ms: number, ...at: Position][] };
export type BombPlant = {
  ms: number;
  at: Position;
  site?: "A" | "B";
  result?: { ms: number; kind: "defused" | "exploded" };
};
export type Motion = {
  /** Optional yaw degrees in frame position order, null if unavailable. */
  facing?: (number | null)[][];
  health?: [ms: number, player: number, hp: number][];
  players: Omit<Combatant, "id">[];
  frames: Frame[];
  deaths: ReplayDeath[];
  utility?: UtilityEffect[];
  projectiles?: Projectile[];
  bomb?: BombPlant;
};
export const motionVersion = 3;
export type RoundGear = { name: string; count: number };
export type RoundPlayer = {
  name: string;
  side: Combatant["side"];
  kills: number;
  deaths: number;
  assists: number;
  openingCash?: number;
  cashAtLive?: number;
  spent?: number;
  buys: RoundGear[];
  buySource?: "recorded" | "inferred";
  loadout?: RoundGear[];
};
export type RoundEconomy = { winner?: Combatant["side"]; players: RoundPlayer[] };
export type Round = {
  number: number;
  duels: Duel[];
  motion?: Motion;
  hasMotion?: boolean;
  economy?: RoundEconomy;
};
export type ReplayPlayerStats = {
  name: string;
  initialSide: Combatant["side"];
  teamKills: number;
  teamDamage: number;
  damageByTeammate?: { name: string; damage: number }[];
  teamFlashes: number;
  selfFlashes: number;
  selfEliminations: number;
  fallDeaths: number;
};
export type Review = { map: string; rounds: Round[]; motionVersion?: number; matchStats?: ReplayPlayerStats[] };
export type WorkerUpdate =
  | { type: "progress"; percent: number }
  | { type: "complete"; review: Review }
  | { type: "error"; message: string };

export function recordDuel(round: Round, duel: Duel) {
  if (duel.attacker.side === duel.victim.side || duel.attacker.id === duel.victim.id) return;
  // Credit the most recent teammate death to this opponent, within this round.
  const traded = round.duels.findLast(
    (previous) =>
      previous.attacker.id === duel.victim.id &&
      previous.victim.side === duel.attacker.side &&
      duel.seconds >= previous.seconds &&
      duel.seconds - previous.seconds <= tradeWindowSeconds,
  );
  if (traded) {
    duel.tradedVictim = traded.victim.name;
    duel.delay = duel.seconds - traded.seconds;
  }
  round.duels.push(duel);
}
