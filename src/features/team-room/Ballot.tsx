import { useState } from "react";
import type { RoomEntry } from "./room-api";
import { players } from "../../data/players";
import { row, ids, members } from "../../data/hub";
import { formatDate, formatMapName } from "../../data/match-format";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import "./ballot.css";
import { ballots } from "./ballots";
export function Ballot({
  practice,
  games,
  me,
  items,
  busy,
  submit,
  remove,
}: {
  practice?: (player: string) => void;
  games: Game[];
  me: string;
  items: RoomEntry[];
  busy: boolean;
  submit: (kind: string, body: string, ref: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}) {
  const [copy, setCopy] = useState<{ text: string; ok: boolean }>();
  const [match, select] = useState(() => new URLSearchParams(location.hash.split("?")[1]).get("match") ?? "");
  const available = games.filter((g) => members(g).length && Number.isFinite(Date.parse(g.finishedAt)));
  const game = match ? available.find((g) => ids(g).includes(match)) : available[0];
  if (!game)
    return match ? <button onClick={() => select("")}>Match unavailable · Show latest vote</button> : null;
  const options = available.slice(0, 20);
  if (!options.includes(game)) options.push(game);
  const gameKey = game.key;
  const refs = new Set([...ids(game), game.key]);
  const candidates = players.filter((p) => row(game, p.steamId)).map((p) => [p.steamId, p.name]);
  const reactions = [
    ["fire", "🔥 On fire"],
    ["cold", "🥶 Ice cold"],
    ["funny", "😂 Chaos"],
    ["close", "😮‍💨 Too close"],
  ];
  const name = players.find((p) => p.steamId === me)?.name;
  function totals(kind: string, choices: string[][]) {
    const votes = ballots(items, kind, refs);
    return choices
      .map(([id, label]) => [label, votes.filter((v) => v.body === id).length] as const)
      .filter(([, n]) => n)
      .sort((a, b) => b[1] - a[1])
      .map(([label, n]) => label + " × " + n)
      .join(" · ");
  }
  const scores = totals("mvp", candidates),
    mood = totals("reaction", reactions);
  const text = [
    "Nupix · Device practice · " + formatMapName(game.map) + " · " + formatDate(game.finishedAt, "en-GB"),
    scores && "MVP · " + scores,
    mood,
    new URL("#hub?tab=room&match=" + encodeURIComponent(game.id), location.href).href,
  ]
    .filter(Boolean)
    .join("\n");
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
      <h3>{practice ? "Practice vote · " + name : "Squad vote"}</h3>
      {practice && (
        <label>
          Voting as
          <select value={me} onChange={(e) => practice(e.target.value)}>
            {players.map((p) => (
              <option key={p.steamId} value={p.steamId}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <select aria-label="Choose match to vote on" value={game.id} onChange={(e) => select(e.target.value)}>
        {options.map((g) => (
          <option key={g.key} value={g.id}>
            {formatDate(g.finishedAt, "en-GB")} · {formatMapName(g.map)} · {g.teamScore?.join("–") ?? "Pending"}
          </option>
        ))}
      </select>
      <p>
        {practice
          ? "This device only. Pass the device and switch voters here. Your profile stays the same. Votes never sync."
          : "Visible to teammates · one pick per category. Counts reflect loaded room entries."}
      </p>
      {group("mvp", candidates)}
      {group("reaction", reactions)}
      {practice && (scores || mood) && (
        <>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopy({ text, ok: true });
              } catch {
                setCopy({ text, ok: false });
              }
            }}
          >
            Copy practice tally
          </button>
          {copy?.text === text &&
            (copy.ok ? (
              <span role="status">Tally copied</span>
            ) : (
              <textarea
                readOnly
                aria-label="Practice tally"
                rows={5}
                onFocus={(e) => e.target.select()}
                value={text}
              />
            ))}
        </>
      )}
    </section>
  );
}
