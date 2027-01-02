import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { summarizeReplayCompetition, type CompetitionPlayer } from "../src/replay/competition.ts";
import { roundEvidence, type RoundEvidence } from "../src/replay/round-insights.ts";
import { buildMatchReview, type ReviewRound } from "../src/data/match-review.ts";
import type { Motion, Review } from "../src/replay/review.ts";

const statsId = "virtual:nupix-replay-stats";
const moduleId = "virtual:nupix-replay-competition";
const roundsId = moduleId + "/rounds";
const resolvedId = "\0" + moduleId;

export function replayCompetitionPlugin(): Plugin {
  let root: string;
  // Share only the generated strings within a single non-watch build.
  let generated: Map<string, string> | undefined;
  return {
    name: "nupix-replay-competition",
    configResolved(config) {
      root = config.root;
      if (config.command === "build" && !config.build.watch) generated = new Map();
    },
    buildStart() {
      generated?.clear();
    },
    resolveId(id) {
      return id === moduleId || id === moduleId + "/players" || id === roundsId || id === statsId
        ? "\0" + id
        : undefined;
    },
    load(id) {
      if (id === resolvedId)
        return `export {default} from "${moduleId}/players";export {default as matchRounds} from "${roundsId}"`;
      const playersOnly = id === resolvedId + "/players";
      if (!playersOnly && id !== "\0" + roundsId && id !== "\0" + statsId) return;
      const cached = generated?.get(id);
      if (cached) return cached;
      const published = join(root, "src", "replay", "published");
      this.addWatchFile(published);
      const files = readdirSync(published)
        .filter((file) => file.endsWith(".json"))
        .sort();
      // Only leaderboard totals are needed here. Avoid importing entire reviews in the browser.
      if (id === "\0" + statsId) {
        const stats: Record<string, Review["matchStats"]> = {};
        for (const name of files) {
          const path = join(published, name);
          this.addWatchFile(path);
          const { matchStats } = JSON.parse(readFileSync(path, "utf8")) as Review;
          if (matchStats?.length) stats[name.slice(0, -5)] = matchStats;
        }
        return "export default " + JSON.stringify(stats);
      }
      const motionRoot = join(root, "public", "replay-data");
      const matches: Record<string, CompetitionPlayer[]> = {};
      const matchRounds: Record<string, { evidence: RoundEvidence[]; results: ReviewRound[] }> = {};
      for (const name of files) {
        const summaryPath = join(published, name);
        this.addWatchFile(summaryPath);
        const review = JSON.parse(readFileSync(summaryPath, "utf8")) as Review;
        const matchId = name.slice(0, -5);
        const rounds = review.rounds.map((round) => {
          if (round.motion || !round.hasMotion || !review.motionVersion) return round;
          const path = join(motionRoot, matchId, `v${review.motionVersion}`, `${round.number}.json`);
          if (!existsSync(path)) return round;
          this.addWatchFile(path);
          return { ...round, motion: JSON.parse(readFileSync(path, "utf8")) as Motion };
        });
        if (generated || playersOnly) {
          const stats = summarizeReplayCompetition(rounds);
          if (stats?.length) matches[matchId] = stats;
        }
        if (generated || !playersOnly)
          matchRounds[matchId] = {
            evidence: rounds.map(roundEvidence),
            results: buildMatchReview(matchId, undefined, review).rounds,
          };
      }
      if (generated) {
        generated.set(resolvedId + "/players", "export default " + JSON.stringify(matches));
        generated.set("\0" + roundsId, "export default " + JSON.stringify(matchRounds));
        return generated.get(id);
      }
      return "export default " + JSON.stringify(playersOnly ? matches : matchRounds);
    },
  };
}
