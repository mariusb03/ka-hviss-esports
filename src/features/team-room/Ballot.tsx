import { useState } from "react";
import type { RoomEntry } from "./room-api";
import { players } from "../../data/players";
import { row, ids, members } from "../../data/hub";
import { formatDate, formatMapName } from "../../data/match-format";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import "./ballot.css";
import { ballots } from "./ballots";
export function Ballot({
  games,
  me,
  items,
  busy,
  submit,
  remove,
}: {
  games: Game[];
  me: string;
  items: RoomEntry[];
  busy: boolean;
  submit: (kind: string, body: string, ref: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}) {
  const [match, select] = useState(() => new URLSearchParams(location.hash.split("?")[1]).get("match") ?? "");
  const available = games.filter((g) => members(g).length && Number.isFinite(Date.parse(g.finishedAt)));
  const game = match ? available.find((g) => ids(g).includes(match)) : available[0];
  if (!game)
    return match ? <button onClick={() => select("")}>Match unavailable · Show latest vote</button> : null;
  const options = available.slice(0, 20);
  if (!options.includes(game)) options.push(game);
  const gameKey = game.key;
  const refs = new Set([...ids(game), game.key]);
  function group(kind: string, choices: string[][]) {
    const votes = ballots(items, kind, refs);
    const mine = votes.find((i) => i.owner === me);
    return (
      <fieldset>
        <legend>{kind === "mvp" ? "Player of the match" : "Your reaction"}</legend>
        {choices.map(([id, label]) => (
          <button
            key={id}
            disabled={busy || !!mine}
            aria-pressed={mine?.body === id}
            onClick={() => submit("vote", id, kind + ":" + gameKey)}
          >
            {label} · {votes.filter((v) => v.body === id).length}
          </button>
        ))}
        {mine && (
          <button disabled={busy} onClick={() => remove(mine.id)}>
            Undo {kind}
          </button>
        )}
      </fieldset>
    );
  }
  return (
    <section className="nu-ballot" aria-label="Squad vote">
      <h3>Squad vote</h3>
      <select aria-label="Choose match to vote on" value={game.id} onChange={(e) => select(e.target.value)}>
        {options.map((g) => (
          <option key={g.key} value={g.id}>
            {formatDate(g.finishedAt, "en-GB")} · {formatMapName(g.map)} · {g.teamScore?.join("–") ?? "Pending"}
          </option>
        ))}
      </select>
      <p>Visible to teammates · one pick per category. Counts reflect loaded room entries.</p>
      {group(
        "mvp",
        players.filter((p) => row(game, p.steamId)).map((p) => [p.steamId, p.name]),
      )}
      {group("reaction", [
        ["fire", "🔥 On fire"],
        ["cold", "🥶 Ice cold"],
        ["funny", "😂 Chaos"],
        ["close", "😮‍💨 Too close"],
      ])}
    </section>
  );
}
