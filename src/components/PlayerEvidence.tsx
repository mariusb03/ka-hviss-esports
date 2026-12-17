import type { CompetitionPlayer } from "../replay/competition";
import { normalizeDemoName, type Round } from "../replay/review";
import { gearList } from "../replay/gear";
import { roundMomentLink } from "../replay/round-insights";

export function PlayerEvidence({
  matchId,
  player,
  rounds,
}: {
  matchId: string;
  player: CompetitionPlayer;
  rounds: Round[];
}) {
  const report = player.review;
  if (!report) return null;
  const { survived, roundCount, untraded, enemyDeaths, early } = report;
  const worst = early?.worst;
  const byNumber = new Map(rounds.map((r) => [r.number, r]));
  return (
    <section className="player-evidence" aria-label="Replay breakdown">
      <dl className="review-metrics">
        {(["CT", "T"] as const).map((side) => {
          const [wins, total] = player.sides?.[side] ?? [0, 0];
          return total > 0 ? (
            <div key={side}>
              <dt>{side} rounds won</dt>
              <dd>
                <strong>{Math.round((wins * 100) / total)}%</strong> {wins}/{total}
              </dd>
            </div>
          ) : null;
        })}
        <div>
          <dt>Survived</dt>
          <dd>
            <strong>
              {survived}/{roundCount}
            </strong>{" "}
            rounds
          </dd>
        </div>
        <div>
          <dt>Untraded deaths</dt>
          <dd>
            {enemyDeaths ? (
              <>
                <strong>
                  {untraded.length}/{enemyDeaths}
                </strong>{" "}
                vs enemies
              </>
            ) : (
              "No deaths to enemies"
            )}
          </dd>
        </div>
        {early && (
          <div>
            <dt>Sampled HP lost before opener</dt>
            <dd>
              <strong>{(early.total / early.rounds).toFixed(1)}</strong> avg · {early.rounds} rounds
            </dd>
          </div>
        )}
      </dl>
      {worst && (
        <a href={roundMomentLink(matchId, worst.round, worst.ms - 5000)}>
          R{worst.round} · Watch the biggest early HP loss (−{worst.hp}) →
        </a>
      )}
      {untraded.length > 0 && (
        <details>
          <summary>Review untraded deaths · {untraded.length}</summary>
          <p>
            No teammate killed the attacker within five seconds. Gear shows the starting loadout. Drops and pickups
            can change it before death.
          </p>
          <div className="player-evidence__links">
            {untraded.map(([round, ms]) => {
              const rows = byNumber
                .get(round)
                ?.economy?.players.filter((p) => normalizeDemoName(p.name) === normalizeDemoName(player.name));
              const gear = rows?.length === 1 ? rows[0].loadout : undefined;
              return (
                <a href={roundMomentLink(matchId, round, ms - 5000)} key={round}>
                  <b>R{round} →</b> {gear?.length ? gearList(gear) : "Loadout unavailable"}
                </a>
              );
            })}
          </div>
        </details>
      )}
    </section>
  );
}
