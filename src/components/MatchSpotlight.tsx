import { uniquePlayerRows } from "../../shared/players.ts";
import { ArenaLights, FinalScore } from "./ResultScene";
import ScrollRow from "./ScrollRow";

import { useEffect, useState } from "react";
import { ArrowRightIcon, StarIcon, PlayIcon } from "@phosphor-icons/react";
import { players } from "../data/players";
import { formatGameMode, formatLeetifyRating, formatDate, mapLabel } from "../data/match-format";
import { mapPhoto, portrait } from "../data/stage";
import { buildMatchReview, type ReviewRound } from "../data/match-review";
import { matchSummary, teamPlayers, rosterIds, type TeamMatch } from "../data/team-match";
import { publishedReview } from "../replay/published";
import { replayVideos } from "../replay/videos";
import { isReverseClip, highlightClipKey, highlightTitle } from "../replay/video-format";
import "./MatchSpotlight.css";

function lineup(match: TeamMatch) {
  const { main } = matchSummary(match);
  return main
    ? teamPlayers({ ...match, stats: uniquePlayerRows(match.stats) }, main.team_number).filter((p) =>
        rosterIds.has(p.steam64_id),
      )
    : [];
}
export function MatchSpotlight({ match }: { match: TeamMatch }) {
  const { score, outcome } = matchSummary(match);
  const leader = lineup(match)[0];
  const member = players.find((p) => p.steamId === leader?.steam64_id);
  const [rounds, setRounds] = useState<ReviewRound[]>([]);
  const clips = replayVideos(match.id);
  const base = "#review-" + match.id;
  useEffect(() => {
    let current = true;
    const load = publishedReview(match.id);
    if (load)
      void load()
        .then((demo) => {
          if (current) setRounds(buildMatchReview(match.id, match, demo).rounds);
        })
        .catch(() => {
          if (current) setRounds([]);
        });
    return () => {
      current = false;
    };
  }, [match]);
  return (
    <div className="broadcast">
      <div className="broadcast-scene" data-outcome={outcome} data-map={match.map_name}>
        <img className="broadcast-map" src={mapPhoto(match.map_name)} alt="" />
        <ArenaLights />
        <div className="broadcast-copy">
          <div>
            <span className={"match-result match-result--" + outcome.toLowerCase()}>{outcome}</span>{" "}
            {formatGameMode(match.data_source)}
          </div>
          <b>
            {mapLabel(match.map_name)} · {formatDate(match.finished_at)}
          </b>
          <strong>
            <FinalScore score={score} />
          </strong>
          <a className="nupix-action" href={base}>
            Review match <ArrowRightIcon weight="bold" />
          </a>
        </div>
        {member && (
          <a
            className="broadcast-star"
            data-exceptional={(leader.leetify_rating ?? 0) >= 0.1 || (leader.total_kills ?? 0) >= 30}
            href={"#player/" + member.steamId}
          >
            <img {...portrait(member)} alt="" />
            <span>
              <small>
                <StarIcon weight="fill" />
                {leader.leetify_rating != null
                  ? formatLeetifyRating(leader.leetify_rating) + " Leetify"
                  : (leader.total_kills ?? "—") + " kills"}
              </small>
              {member.name}
            </span>
          </a>
        )}
      </div>
      {rounds.length > 0 && (
        <>
          <details className="round-index">
            <summary>Jump to round · {rounds.length} rounds</summary>
            <ScrollRow as="nav" subject="rounds" className="round-rail" aria-label="Jump to round">
              {rounds.map((r) => {
                const clip = clips.find((c) => c.round === r.number);
                const result = r.winner === "main" ? "W" : r.winner === "opponent" ? "L" : "–";
                const label =
                  "Round " +
                  r.number +
                  " · " +
                  result +
                  (clip ? " · " + clip.player + " " + highlightTitle(clip) : "");
                return (
                  <a
                    key={r.number}
                    href={base + "/rounds/" + r.number}
                    title={label}
                    aria-label={label}
                    data-clip={clip ? true : undefined}
                  >
                    R{r.number}
                    <b data-side={r.winner}>{result}</b>
                  </a>
                );
              })}
            </ScrollRow>
          </details>
        </>
      )}
    </div>
  );
}
export function MatchStrip({
  match,
  expanded,
  compact,
  toggle,
}: {
  match: TeamMatch;
  expanded: boolean;
  compact: boolean;
  toggle: () => void;
}) {
  const { score, outcome } = matchSummary(match);
  const members = lineup(match);
  const clips = replayVideos(match.id);
  const [clip] = clips;
  const top = members[0] ?? match.stats.find((r) => rosterIds.has(r.steam64_id));
  const map = mapLabel(match.map_name);
  const action = compact ? "Stats" : "Spotlight";
  return (
    <article className="fixture" data-open={expanded} data-outcome={outcome}>
      {!compact && (
        <div className="match-panorama" aria-hidden="true">
          <img
            style={{ viewTransitionName: "map-" + match.id }}
            loading="lazy"
            src={mapPhoto(match.map_name)}
            alt=""
          />
          <i />
        </div>
      )}
      <a href={"#review-" + match.id} className="fixture-map">
        {compact && (
          <img
            style={{ viewTransitionName: "map-" + match.id }}
            src={mapPhoto(match.map_name)}
            loading="lazy"
            alt=""
          />
        )}
        <span>
          {map}
          <small>{formatDate(match.finished_at)}</small>
        </span>
      </a>
      <span className={"match-result match-result--" + outcome.toLowerCase()}>{outcome}</span>
      <b>
        <FinalScore score={score} />
      </b>
      {top ? (
        <a className="result-star" href={"#review-" + match.id + "/stats?player=" + top.steam64_id}>
          <img {...portrait(players.find((p) => p.steamId === top.steam64_id)!)} alt="" />
          <span>
            {top.name}
            <small>
              {top.total_kills ?? "—"} K · {top.total_deaths ?? "—"} D
              <span className="mobile-adr"> · {top.dpr == null ? "—" : Math.round(top.dpr)} ADR</span>
            </small>
          </span>
          <span className="fixture-impact">
            <span>
              ADR <strong>{top.dpr == null ? "—" : Math.round(top.dpr)}</strong>
            </span>
            <span>
              Leetify{" "}
              <strong data-down={(top.leetify_rating ?? 0) < 0}>{formatLeetifyRating(top.leetify_rating)}</strong>
            </span>
          </span>
        </a>
      ) : (
        <span />
      )}
      <div className="result-plays">
        {publishedReview(match.id) && <a href={"#review-" + match.id + "/rounds"}>2D replay</a>}
        {clip ? (
          <a
            className="surface-button"
            href={
              "#highlights/" +
              match.id +
              "/" +
              highlightClipKey(clip) +
              "?match=" +
              match.id +
              (isReverseClip(clip) ? "&view=reverse" : "")
            }
          >
            <PlayIcon weight="fill" />
            Play clip
          </a>
        ) : (
          <a className="surface-button" href={"#review-" + match.id}>
            Review <ArrowRightIcon />
          </a>
        )}
      </div>
      <button
        className="result-expand"
        aria-expanded={expanded}
        aria-label={(expanded ? "Close " : "") + action + " · " + map + " " + score}
        onClick={toggle}
      >
        {expanded ? "Close" : action} {expanded ? "−" : "+"}
      </button>
    </article>
  );
}
