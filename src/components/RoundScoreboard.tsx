import ScrollRow from "./ScrollRow";
import { gearList } from "../replay/gear";
import type { RoundEconomy } from "../replay/review";

const cash = (value?: number) => (value === undefined ? "—" : `${value.toLocaleString("en-US")}`);

export default function RoundScoreboard({ economy }: { economy?: RoundEconomy }) {
  if (!economy)
    return (
      <p className="round-economy__empty">
        Economy data is unavailable for this round. The map and duel log are still available.
      </p>
    );
  const spend = (side: "CT" | "T") => {
    const rows = economy.players.filter((p) => p.side === side);
    return rows.length && rows.every((p) => Number.isFinite(p.spent))
      ? rows.reduce((sum, p) => sum + (p.spent ?? 0), 0)
      : undefined;
  };
  const totals = { CT: spend("CT"), T: spend("T") };
  const totalSpend = (totals.CT ?? 0) + (totals.T ?? 0);
  return (
    <section className="round-economy" aria-label="Round scoreboard and economy">
      {totals.CT !== undefined && totals.T !== undefined && totalSpend > 0 && (
        <div className="round-spend">
          <strong>CT ${cash(totals.CT)}</strong>
          <span>Round spend</span>
          <strong>T ${cash(totals.T)}</strong>
          <i aria-hidden="true">
            <b style={{ width: (totals.CT * 100) / totalSpend + "%" }} />
          </i>
        </div>
      )}
      <p className="nupix-muted">
        Cash and loadout are shown at the end of freeze time. Spend includes purchases recorded through the round.
      </p>
      {(["CT", "T"] as const).map((side) => {
        const rows = economy.players
          .filter((player) => player.side === side)
          .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name));
        if (!rows.length) return null;
        const total = totals[side];
        const label = side === "CT" ? "Counter-Terrorists" : "Terrorists";
        return (
          <section key={side} className="round-economy__side">
            <header>
              <h4>{label}</h4>
              <div>
                <span>Team spend {cash(total)}</span>
                {economy.winner === side && <strong className="round-win">Round winner</strong>}
              </div>
            </header>
            <ScrollRow
              subject="scoreboard"
              className="scoreboard-scroll"
              role="region"
              tabIndex={0}
              aria-label={`${label} economy`}
            >
              <table className="scoreboard economy-scoreboard">
                <caption className="sr-only">{label} round scoreboard</caption>
                <thead>
                  <tr>
                    <th scope="col">Player</th>
                    <th scope="col">K / D / A</th>
                    <th scope="col">Opening cash</th>
                    <th scope="col">Cash at live</th>
                    <th scope="col">Spent</th>
                    <th scope="col">Bought</th>
                    <th scope="col">Loadout at live</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((player, index) => (
                    <tr key={`${player.name}-${index}`}>
                      <th scope="row">{player.name}</th>
                      <td>
                        {player.kills} / {player.deaths} / {player.assists}
                      </td>
                      <td>{cash(player.openingCash)}</td>
                      <td>{cash(player.cashAtLive)}</td>
                      <td>{cash(player.spent)}</td>
                      <td>
                        {gearList(player.buys) || (player.spent === 0 ? "None" : "—")}
                        {player.buySource === "inferred" && (
                          <small className="round-economy__inferred">Inferred</small>
                        )}
                      </td>
                      <td>{player.loadout ? gearList(player.loadout) || "None" : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollRow>
          </section>
        );
      })}
      <p className="nupix-muted">
        Inferred buys are items gained when cash spend rose. The loadout also includes saved or dropped gear.
      </p>
    </section>
  );
}
