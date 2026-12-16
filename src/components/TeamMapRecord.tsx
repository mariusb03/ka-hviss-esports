import ScrollRow from "./ScrollRow";
import { useState } from "react";
import { mapLabel } from "../data/match-format";
import type { TeamMapRecord as MapRecord } from "../data/team-map-record";

const orders = {
  played: { label: "Matches played", value: (row: MapRecord) => row.played },
  winRate: { label: "Win rate", value: (row: MapRecord) => row.wins / row.played },
  difference: { label: "Round difference", value: (row: MapRecord) => row.difference },
};

export default function TeamMapRecord({ maps, matchCount }: { maps: MapRecord[]; matchCount: number }) {
  const [sort, setSort] = useState<keyof typeof orders>("played");
  const order = orders[sort].value;
  const rows = maps.toSorted((a, b) => order(b) - order(a) || b.played - a.played || a.map.localeCompare(b.map));
  const scored = maps.reduce((total, row) => total + row.played, 0);
  return (
    <section aria-labelledby="team-map-record-title" className="leaderboard-section">
      <header className="match-review__section-heading">
        <h2 id="team-map-record-title">Team map record</h2>
        {scored > 0 && (
          <label className="match-review__picker">
            Sort by
            <select value={sort} onChange={(event) => setSort(event.target.value as keyof typeof orders)}>
              {Object.entries(orders).map(([id, entry]) => (
                <option key={id} value={id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {scored ? (
        <>
          <p className="match-review__legend leaderboard-map-note">
            {scored} of {matchCount} matches in this period have a verified map and Nupix-side score.
          </p>
          <ScrollRow
            subject="scoreboard"
            className="scoreboard-scroll"
            role="region"
            tabIndex={0}
            aria-label="Nupix map records"
          >
            <table className="scoreboard">
              <caption className="sr-only">Match results by map for the selected period.</caption>
              <thead>
                <tr>
                  <th scope="col">Map</th>
                  <th scope="col">Played</th>
                  <th scope="col">Wins</th>
                  <th scope="col">Draws</th>
                  <th scope="col">Losses</th>
                  <th scope="col">Win rate</th>
                  <th scope="col">Round diff.</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.map}>
                    <th scope="row">{mapLabel(row.map)}</th>
                    <td>{row.played}</td>
                    <td>{row.wins}</td>
                    <td>{row.draws}</td>
                    <td>{row.losses}</td>
                    <td>{((row.wins * 100) / row.played).toFixed(0)}%</td>
                    <td className={row.difference > 0 ? "stat-up" : row.difference < 0 ? "stat-down" : undefined}>
                      {row.difference > 0 ? "+" : ""}
                      {row.difference}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRow>
        </>
      ) : (
        <p className="leaderboard-status">No matches in this period have a recorded map and Nupix-side score.</p>
      )}
      <a className="back-link" href="#map-prep">
        Open Map Prep →
      </a>
    </section>
  );
}
