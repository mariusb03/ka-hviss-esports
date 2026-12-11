import type { Motion, RoundEconomy } from "../replay/review";

const formatCash = (value: number | undefined) =>
  value === undefined ? "—" : `$${value.toLocaleString("en-US")}`;

export default function ReplayLiveScoreboard({ motion, economy, casualties, alive, follow, onFollow }: {
  motion: Motion;
  economy?: RoundEconomy;
  casualties: Motion["deaths"];
  alive: Set<number>;
  follow: number | null;
  onFollow: (player: number | null) => void;
}) {
  return <section className="live-scoreboard" aria-label="Live scoreboard">
    <div className="live-scoreboard__heading">
      <h4>Live scoreboard</h4>
      {economy?.winner && <span title="Recorded result for this round">{economy.winner} won the round</span>}
    </div>
    <table>
      <thead><tr><th scope="col">Player</th><th scope="col" title="Kills at this point in the round">Kills</th>
        {economy && <th scope="col" title="Cash at the end of freeze time">Cash at live</th>}
        {economy && <th scope="col" title="Recorded spend for the full round">Spent</th>}
      </tr></thead>
      <tbody>
        {(["CT", "T"] as const).flatMap(side => motion.players.map((player, index) => {
          if (player.side !== side) return null;
          const out = casualties.some(death => death.victim === index);
          const kills = casualties.filter(death => death.attacker === index &&
            motion.players[death.victim]?.side !== side).length;
          const rows = economy?.players.filter(row => row.name === player.name && row.side === player.side);
          const wallet = rows?.length === 1 ? rows[0] : undefined;
          const status = out ? "Out" : alive.has(index) ? "Alive" : "Unseen";
          return <tr key={index} data-out={out}>
            <th scope="row">
              <button className="live-scoreboard__player" aria-pressed={follow === index} type="button"
                onClick={() => onFollow(follow === index ? null : index)}>
                <span className={`live-scoreboard__side round-playback__${side.toLowerCase()}`}>{side}</span>
                <span className="live-scoreboard__name" title={player.name}>{player.name}</span>
                <small>{status}</small>
              </button>
            </th>
            <td>{kills}</td>
            {economy && <td>{formatCash(wallet?.cashAtLive)}</td>}
            {economy && <td>{formatCash(wallet?.spent)}</td>}
          </tr>;
        }))}
      </tbody>
    </table>
  </section>;
}
