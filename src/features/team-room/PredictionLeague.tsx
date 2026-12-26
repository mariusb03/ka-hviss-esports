import type { TeamHistory } from "../../data/team-history";
import { useEffect, useState } from "react";
import { players } from "../../data/players";
import { questions } from "../../data/picks";
import { ids } from "../../data/hub";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { publishedReview } from "../../replay/published";
import damage from "virtual:nupix-replay-stats";
import type { RoomEntry } from "./room-api";
import { openingKill, predictionLeague, predictionYears } from "./predictions";
export default function PredictionLeague({
  history,
  items,
  me,
  player,
  ready,
  authenticated,
  busy,
  submit,
  onMessage,
}: {
  history?: TeamHistory;
  items: RoomEntry[];
  me: string;
  player: string;
  ready: boolean;
  authenticated: boolean;
  busy: boolean;
  submit: (body: string, day: string) => Promise<void>;
  onMessage: (message: string) => void;
}) {
  const [day] = useState(() => new Date().toISOString().slice(0, 10));
  const [first, found] = useState<Record<string, string>>({});
  const [cutoff, time] = useState(() => Date.now() + 3600000);
  useEffect(() => {
    const t = setInterval(() => time(Date.now() + 3600000), 30000);
    return () => clearInterval(t);
  }, []);
  const [year, season] = useState(day.slice(0, 4));
  const [answers, edit] = useState(["true", player, player, "21", player, "false"]);
  const { picks, table } = predictionLeague(items, history?.matches ?? [], year, first, damage, history);
  async function check(game: Game) {
    try {
      const review = await ids(game).map(publishedReview).find(Boolean)?.();
      const killer = openingKill(game, review);
      if (killer) found((old) => ({ ...old, [game.id]: killer }));
      else onMessage("No confirmed opening kill available.");
    } catch {
      onMessage("Replay unavailable.");
    }
  }
  return (
    <>
      <h3>Prediction league</h3>
      {history?.incomplete && <p>Tickets affected by missing history stay pending until the feed recovers.</p>}
      <p>
        One ticket per UTC day. First archived match finishing at least an hour after submission. One point per
        correct pick. Ties count. Missing evidence stays unscored.
      </p>
      {items.some((i) => i.owner === me && i.kind === "pick" && i.created.startsWith(day)) ? (
        <b>Today’s ticket is locked.</b>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(JSON.stringify(answers), day);
          }}
        >
          {questions.map((q, i) => (
            <label key={q}>
              {q}{" "}
              <select
                value={answers[i]}
                onChange={(e) => edit(answers.map((a, j) => (i === j ? e.target.value : a)))}
              >
                {i === 0 || i === 5 ? (
                  <>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </>
                ) : i === 3 ? (
                  Array.from({ length: 60 }, (_, n) => <option key={n}>{n + 1}</option>)
                ) : (
                  players.map((p) => (
                    <option key={p.steamId} value={p.steamId}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          ))}
          <p>
            {authenticated ? "Team entry" : "Practice · this device only"} · If locked now, games finishing from
            approximately {new Date(cutoff).toLocaleString()} local time qualify.
          </p>
          <button disabled={busy || !ready}>Lock picks</button>
        </form>
      )}
      <label>
        Season{" "}
        <select value={year} onChange={(e) => season(e.target.value)}>
          {predictionYears(items, day).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </label>
      {table.map(({ player, points, scored }) => (
        <p key={player.steamId}>
          {player.name} · {points} / {scored} points
        </p>
      ))}
      {picks.map((i) => (
        <details key={i.id}>
          <summary>
            {players.find((player) => player.steamId === i.owner)?.name ?? "Guest"} · {i.created.slice(0, 10)} ·{" "}
            {i.game?.map ?? "Pending"}
          </summary>
          {questions.map((q, j) => (
            <p key={q}>
              {q} · {players.find((p) => p.steamId === i.answers[j])?.name ?? i.answers[j]} ·{" "}
              {i.score[j] == null ? "—" : i.score[j] ? "✓" : "×"}
            </p>
          ))}
          {i.game && i.score[4] == null && (
            <button onClick={() => i.game && check(i.game)}>Check replay for first kill</button>
          )}
        </details>
      ))}
    </>
  );
}
