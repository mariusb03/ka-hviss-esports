import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { summarizeReplayCompetition, type CompetitionPlayer } from "../src/replay/competition.ts";
import type { Motion, Review } from "../src/replay/review.ts";

const moduleId = "virtual:nupix-replay-competition";
const resolvedId = "\0" + moduleId;

export function replayCompetitionPlugin(): Plugin {
  let root: string;
  return {
    name: "nupix-replay-competition",
    configResolved(config) { root = config.root; },
    resolveId(id) { return id === moduleId ? resolvedId : undefined; },
    load(id) {
      if (id !== resolvedId) return;
      const published = join(root, "src", "replay", "published");
      const motionRoot = join(root, "public", "replay-data");
      const matches: Record<string, CompetitionPlayer[]> = {};
      this.addWatchFile(published);
      for (const name of readdirSync(published).filter(file => file.endsWith(".json")).sort()) {
        const summaryPath = join(published, name);
        this.addWatchFile(summaryPath);
        const review = JSON.parse(readFileSync(summaryPath, "utf8")) as Review;
        const matchId = name.slice(0, -5);
        const rounds = review.rounds.map(round => {
          if (round.motion || !round.hasMotion || !review.motionVersion) return round;
          const path = join(motionRoot, matchId, `v${review.motionVersion}`, `${round.number}.json`);
          if (!existsSync(path)) return round;
          this.addWatchFile(path);
          return { ...round, motion: JSON.parse(readFileSync(path, "utf8")) as Motion };
        });
        const stats = summarizeReplayCompetition(rounds);
        if (stats?.length) matches[matchId] = stats;
      }
      return `export default ${JSON.stringify(matches)};`;
    },
  };
}
