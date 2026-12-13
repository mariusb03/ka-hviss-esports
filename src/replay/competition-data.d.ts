declare module "virtual:nupix-replay-competition" {
  const matches: Readonly<Record<string, readonly import("./competition").CompetitionPlayer[] | undefined>>;
  export const matchRounds: Readonly<Record<string, {
    evidence: readonly import("./round-insights").RoundEvidence[];
    results: readonly import("../data/match-review").ReviewRound[];
  } | undefined>>;
  export default matches;
}
