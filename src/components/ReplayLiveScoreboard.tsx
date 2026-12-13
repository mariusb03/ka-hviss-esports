import type { Motion, RoundEconomy } from "../replay/review";

const formatCash = (value: number | undefined) =>
  value === undefined ? "—" : `$${value.toLocaleString("en-US")}`;

export default function ReplayLiveScoreboard({
  motion,
  economy,
  casualties,
  alive,
  follow,
  onFollow,
}: {
  motion: Motion;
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
          <tbody key={side}>
            <tr className="live-scoreboard__team" data-side={side}>
              <th scope="rowgroup" colSpan={economy ? 3 : 2}>
                {side === "CT" ? "Counter-Terrorists" : "Terrorists"}
              </th>
            </tr>
            {motion.players.map((player, index) => {
              if (player.side !== side) return null;
              const out = casualties.some((death) => death.victim === index);
              const kills = casualties.filter(
                (death) => death.attacker === index && motion.players[death.victim]?.side !== side,
              ).length;
              const rows = economy?.players.filter((row) => row.name === player.name && row.side === player.side);
              const wallet = rows?.length === 1 ? rows[0] : undefined;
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
                      <span className="live-scoreboard__name" title={player.name}>
                        {player.name}
                      </span>
                      <small>{status}</small>
                    </button>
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
