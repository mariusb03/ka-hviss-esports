import ScrollRow from "./ScrollRow";
import { useEffect, useState } from "react";
import { buildMatchReview } from "../data/match-review";
import { recentMatch, rosterIds } from "../data/team-match";
import { publishedReview } from "../replay/published";
import { players } from "../data/players";
import { normalizeDemoName } from "../replay/review";
import type { PublishedHighlight } from "../replay/videos";
export default function ClipLineup({ clip }: { clip: PublishedHighlight }) {
  const id = clip.matchId;
  const [report, setReport] = useState(() => buildMatchReview(id, recentMatch(id)));
  useEffect(() => {
    let current = true;
    const load = publishedReview(id);
    if (load)
      void load()
        .then((demo) => {
          if (current) setReport(buildMatchReview(id, recentMatch(id), demo));
        })
        .catch(() => {
          /* Keep the available match summary. */
        });
    return () => {
      current = false;
    };
  }, [id]);
  const roster = [...report.mainPlayers, ...report.opponentPlayers].filter((row) => rosterIds.has(row.steam64_id));
  if (!roster.length) return null;
  return (
    <ScrollRow as="nav" subject="lineup" className="clip-lineup" aria-label="Nupix match lineup">
      <a href={"#review-" + id}>
        Match review{" "}
        <strong>
          {report.mainScore != null && report.opponentScore != null
            ? report.mainScore + "–" + report.opponentScore
            : clip.score}
        </strong>
      </a>
      {roster.map((row) => {
        const p = players.find((p) => p.steamId === row.steam64_id)!;
        return (
          <a
            key={p.steamId}
            href={"#player/" + p.steamId}
            data-featured={[p.name, row.name].some((n) => normalizeDemoName(n) === normalizeDemoName(clip.player))}
          >
            <img src={p.image} alt="" />
            {p.name}
            <small>
              K/D · {row.total_kills} / {row.total_deaths}
            </small>
          </a>
        );
      })}
    </ScrollRow>
  );
}
