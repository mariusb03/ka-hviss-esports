import { useState } from "react";
import { players } from "../../data/players";
import type { ScoreboardPlayer } from "../../data/match-scoreboard";
import type { ReplayPlayerStats } from "../../replay/review";
import { categories, teamStats } from "./categories";
import "./matrix.css";

export function MatchMatrix({
  teams,
  replayStats,
  selected,
  choose,
}: {
  teams: { ranked: boolean; name: string; rows: ScoreboardPlayer[] }[];
  replayStats?: ReplayPlayerStats[];
  selected: string;
  choose: (id: string) => void;
}) {
  const [active, setActive] = useState("Performance");
  const first = categories(teams[0].rows[0], replayStats);
  const tabs = Object.keys(first);
  const cols = first[active];
  function open(id: string) {
    choose(id);
    requestAnimationFrame(() => {
      const panel = document.getElementById("player-breakdown");
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "center" });
    });
  }
  return (
    <div className="match-matrix">
      <div role="tablist" aria-label="Stat categories">
        {tabs.map((tab, i) => (
          <button
            key={tab}
            id={"category-" + i}
            role="tab"
            aria-selected={active === tab}
            aria-controls="match-values"
            tabIndex={active === tab ? 0 : -1}
            onClick={() => setActive(tab)}
            onKeyDown={(event) => {
              const dest = (
                {
                  ArrowLeft: (i + tabs.length - 1) % tabs.length,
                  ArrowRight: (i + 1) % tabs.length,
                  Home: 0,
                  End: tabs.length - 1,
                } as Record<string, number>
              )[event.key];
              if (typeof dest !== "number") return;
              event.preventDefault();
              setActive(tabs[dest]);
              document.getElementById("category-" + dest)?.focus();
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      <div
        key={active}
        id="match-values"
        role="tabpanel"
        tabIndex={0}
        aria-labelledby={"category-" + tabs.indexOf(active)}
      >
        <table aria-label={active}>
          <thead>
            <tr>
              <th scope="col">Player</th>
              {cols.map(([label]) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          {teams.map((team) => {
            const scores = teamStats(team.rows, active, replayStats);
            return (
              <tbody key={team.name}>
                <tr>
                  <th scope="rowgroup" colSpan={cols.length + 1}>
                    <span>
                      {team.name} · {team.rows.length}
                    </span>
                  </th>
                </tr>
                {team.rows.map((p, index) => {
                  const member = players.find((m) => m.steamId === p.steam64_id);
                  return (
                    <tr key={p.steam64_id} data-selected={p.steam64_id === selected}>
                      <th scope="row">
                        <button
                          onClick={() => open(p.steam64_id)}
                          aria-pressed={p.steam64_id === selected}
                          aria-controls="player-breakdown"
                        >
                          {member ? (
                            <img src={member.image} alt="" />
                          ) : (
                            <i aria-hidden="true">{Array.from(p.name)[0]}</i>
                          )}
                          <span>{p.name}</span>
                        </button>
                      </th>
                      {scores[index].map(([label, parts]) => {
                        const value = parts[0].text;
                        return (
                          <td
                            key={label}
                            data-empty={parts.every((part) => part.raw === undefined)}
                            data-sign={
                              value.startsWith("+") ? "positive" : value.startsWith("-") ? "negative" : undefined
                            }
                          >
                            {/^\d+(\.\d+)?%$/.test(value) && (
                              <i aria-hidden="true" style={{ width: Math.min(100, parseFloat(value)) + "%" }} />
                            )}
                            {parts.map((part, i) => (
                              <span key={i}>
                                {i > 0 && " / "}
                                {part.text}
                                {team.ranked && part.best && (
                                  <span
                                    role="img"
                                    aria-label="Best on team"
                                    title="Best on team"
                                    className="detail-star"
                                  >
                                    ★
                                  </span>
                                )}
                              </span>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}
