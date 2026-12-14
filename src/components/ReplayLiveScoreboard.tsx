import { gearList } from "../replay/gear";
import { players } from "../data/players";
import { normalizeDemoName } from "../replay/review";
import type { Motion, RoundEconomy } from "../replay/review";

const formatCash = (value: number | undefined) =>
  value === undefined ? "—" : `$${value.toLocaleString("en-US")}`;

export default function ReplayLiveScoreboard({
  motion,
  ms,
  economy,
  casualties,
  alive,
  follow,
  onFollow,
}: {
  motion: Motion;
  ms: number;
  economy?: RoundEconomy;
  casualties: Motion["deaths"];
  alive: Set<number>;
  follow: number | null;
  onFollow: (player: number | null) => void;
}) {
  return (
    <section className="live-scoreboard" aria-label="Live scoreboard">
      <div className="live-scoreboard__heading">
        <h4>Live scoreboard</h4>
        <span>{economy ? "Cash at start of play" : "Round kills and deaths"}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col" title="Kills and deaths at this point in the round">
              K / D
            </th>
            {economy && <th scope="col">Cash</th>}
          </tr>
        </thead>
        {(["CT", "T"] as const).map((side) => (
          <tbody key={side} data-team={side}>
            <tr className="live-scoreboard__team" data-side={side}>
              <th scope="rowgroup">{side === "CT" ? "Counter-Terrorists" : "Terrorists"}</th>
              <th scope="col">K / D</th>
              {economy && (
                <th scope="col" title="Cash at start of play">
                  Cash
                </th>
              )}
            </tr>
            {motion.players.map((player, index) => {
              if (player.side !== side) return null;
              const out = casualties.some((death) => death.victim === index);
              const kills = casualties.filter(
                (death) => death.attacker === index && motion.players[death.victim]?.side !== side,
              ).length;
              const rows = economy?.players?.filter((row) => row.name === player.name && row.side === player.side);
              const wallet = rows?.length === 1 ? rows[0] : undefined;
              const portrait = players.find((p) => normalizeDemoName(p.name) === normalizeDemoName(player.name));
              const hp = out ? 0 : motion.health?.findLast(([at, id]) => id === index && at <= ms)?.[2];
              const status = out ? "Out" : alive.has(index) ? "Alive" : "Unseen";
              return (
                <tr key={index} data-out={out}>
                  <th scope="row">
                    <button
                      className="live-scoreboard__player"
                      aria-pressed={follow === index}
                      type="button"
                      onClick={() => onFollow(follow === index ? null : index)}
                    >
                      {portrait && <img width="23" height="23" src={portrait.image} alt="" />}
                      <span className="live-scoreboard__name" title={player.name}>
                        {player.name}
                      </span>
                      <small>{!out && hp != null && alive.has(index) ? hp + " HP" : status}</small>
                      {wallet?.loadout?.length ? (
                        <small className="live-gear" title={gearList(wallet.loadout)}>
                          {gearList(wallet.loadout)}
                        </small>
                      ) : null}
                    </button>
                    {motion.health && hp != null && (
                      <div className="vitality" aria-hidden="true">
                        <div style={{ width: hp + "%" }} />
                      </div>
                    )}
                  </th>
                  <td>
                    {kills} / {out ? 1 : 0}
                  </td>
                  {economy && <td>{formatCash(wallet?.cashAtLive)}</td>}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </section>
  );
}
