import { useState } from "react";
import { matchRounds } from "virtual:nupix-replay-competition";
import { formatLeetifyRating, formatRatingChange } from "../../data/match-format";
import type { TeamMatch } from "../../data/team-match";
import { momentum, squadLeaders } from "./session";
import "./MatchPulse.css";

export function MatchPulse({ match }: { match: TeamMatch }) {
  const [active, setActive] = useState(1);
  const leaders = squadLeaders(match);
  const lead = leaders[0];
  const flow = momentum(match, matchRounds[match.id]?.results ?? []);
  if (!lead && !flow) return null;
  const base = "#review-" + match.id;
  return (
    <div className="game-pulse">
      {lead && (
        <div className="game-award">
          {leaders.length > 1 && <strong>Joint MVP</strong>}
          {leaders.map((p) => (
            <a key={p.steam64_id} href={base + "/stats?player=" + encodeURIComponent(p.steam64_id)}>
              {leaders.length === 1 ? (
                <strong>
                  Squad MVP<span className="sr-only"> · {p.name}</span>
                </strong>
              ) : (
                p.name
              )}
            </a>
          ))}
          <span>Top Leetify {formatLeetifyRating(lead.leetify_rating)}</span>
          {leaders.length === 1 && lead.form_delta != null && lead.form_matches != null && (
            <span data-trend={Math.sign(lead.form_delta)}>
              {formatLeetifyRating(lead.form_delta)} vs prior {lead.form_matches}
            </span>
          )}
          {leaders.length === 1 && lead.cs_rating_change != null && (
            <span data-trend={Math.sign(lead.cs_rating_change)}>
              CS Rating {formatRatingChange(lead.cs_rating_change)}
            </span>
          )}
        </div>
      )}
      {flow && (
        <div className="game-flow">
          <a href={base + "/rounds/" + (flow.end - flow.longest + 1)}>
            {flow.longest > 1 ? (
              <>
                R{flow.end - flow.longest + 1}–{flow.end} · {flow.longest} straight{" "}
                {flow.steps[flow.end - 1].won ? "wins" : "losses"}
              </>
            ) : (
              "Alternating rounds"
            )}{" "}
            ↗
          </a>
          <div role="toolbar" aria-label="Replay rounds · use left and right arrows">
            {flow.steps.map((r) => {
              const label = "Round " + r.number + " · " + (r.won ? "Win" : "Loss") + " · " + r.score;
              return (
                <a
                  key={r.number}
                  tabIndex={r.number === Math.min(active, flow.steps.length) ? 0 : -1}
                  onFocus={() => setActive(r.number)}
                  onKeyDown={(event) => {
                    const link = event.currentTarget;
                    const target =
                      event.key === "ArrowLeft"
                        ? link.previousElementSibling
                        : event.key === "ArrowRight"
                          ? link.nextElementSibling
                          : null;
                    if (target instanceof HTMLAnchorElement) {
                      event.preventDefault();
                      target.focus();
                    }
                  }}
                  href={base + "/rounds/" + r.number}
                  title={label}
                  aria-label={label}
                  data-won={r.won}
                >
                  <i style={{ animationDelay: r.number * 22 + "ms" }} />
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
