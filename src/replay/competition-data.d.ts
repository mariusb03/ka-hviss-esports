declare module "virtual:nupix-replay-competition" {
  const matches: Readonly<Record<string, readonly import("./competition").CompetitionPlayer[] | undefined>>;
  export default matches;
}
