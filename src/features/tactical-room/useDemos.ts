import { useMemo } from "react";
import { ids } from "../../data/hub";
import { publishedReview } from "../../replay/published";
import type { Motion } from "../../replay/review";
import maps from "../../replay/maps.json";
import { useResource, readJson } from "../../data/use-resource";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import type { Sample } from "./evidence";
async function sample(game: Game, key: string, signal: AbortSignal) {
  const review = await publishedReview(key)!();
  const result: Sample[] = [];
  let missing = 0;
  for (let i = 0; i < review.rounds.length; i += 4) {
    signal.throwIfAborted();
    const batch = await Promise.all(
      review.rounds.slice(i, i + 4).map(async (r) => {
        try {
          const motion =
            r.motion ??
            (r.hasMotion
              ? await readJson<Motion>(
                  "/replay-data/" + key + "/v" + review.motionVersion + "/" + r.number + ".json",
                  signal,
                )
              : undefined);
          if (motion?.frames.length) return { motion, key, winner: r.economy?.winner, game, round: r.number };
        } catch {
          signal.throwIfAborted();
        }
      }),
    );
    for (const r of batch)
      if (r) result.push(r);
      else missing++;
  }
  return { result, missing };
}
export function useAvailable(games: Game[]) {
  const available = useMemo(
    () =>
      games.flatMap((game) => {
        const key = ids(game).find((id) => publishedReview(id));
        return key && game.map && Object.hasOwn(maps, game.map) ? [{ game, key }] : [];
      }),
    [games],
  );
  return available;
}
export function useDemos(available: ReturnType<typeof useAvailable>, map: string, game: string) {
  const options = available.filter((v) => v.game.map === map);
  const loader = useMemo(() => {
    const choices = available
      .filter((v) => v.game.map === map && (!game || game === "recent" || v.key === game))
      .slice(0, game === "recent" ? 3 : 1);
    if (!choices.length) return;
    return async (signal: AbortSignal) => {
      const result: Sample[] = [];
      let missing = 0;
      for (const v of choices) {
        const part = await sample(v.game, v.key, signal);
        result.push(...part.result);
        missing += part.missing;
      }
      return { result, missing };
    };
  }, [available, map, game]);
  const { data, error, retry } = useResource(loader);
  return { options, data, error, retry };
}
