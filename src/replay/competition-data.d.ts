declare module "virtual:nupix-replay-competition" {
  const matches: Readonly<Record<string, readonly import("./competition").CompetitionPlayer[] | undefined>>;
  export const matchRounds: Readonly<
    Record<
      string,
      | {
          evidence: readonly import("./round-insights").RoundEvidence[];
          results: readonly import("../data/match-review").ReviewRound[];
        }
      | undefined
    >
  >;
  export default matches;
}

declare module "virtual:nupix-replay-stats" {
  const stats: Readonly<Record<string, import("./review").ReplayPlayerStats[] | undefined>>;
  export default stats;
}

declare module "virtual:nupix-clip-scores" {
  const scores: Readonly<Record<string, string | undefined>>;
  export const runtimes: Readonly<Record<string, number | undefined>>;
  export default scores;
}
