import { useMemo, useState } from "react";
import competition from "virtual:nupix-replay-competition";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { mapPhoto, portrait } from "../../data/stage";
import { formatMapName } from "../../data/match-format";
import { pct, won } from "../../data/hub";
import { scout, lineup, record, rosterIds } from "./model";
import "./builder.css";
import { Night } from "./Night";
import { formatLeetifyRating } from "../../data/match-format";

const winRate = (games: Game[]) => pct(games.filter(won).length, games.length);
const storageKey = "nupix-squad-draft";
function initial(recent: string[]) {
  const seed = new URLSearchParams(location.hash.split("?")[1]).get("five");
  if (seed !== null) return rosterIds(seed);
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (saved !== null) return rosterIds(saved);
  } catch {
    /* Private browsing */
  }
  return recent;
}

export default function Builder({
  games,
  night,
  refresh,
}: {
  games: Game[];
  night?: boolean;
  refresh?: () => void;
}) {
  const data = useMemo(() => scout(games, competition), [games]);
  const [ids, set] = useState(() => initial(data.recent));
  const [out, swap] = useState("");
  const [locked, lock] = useState(!!night && ids.length === 5);
  const draft = lineup(data, ids);
  const { slots, shared, maps, pairs, entry, support } = draft;
  const full = ids.length === 5;
  const outgoing = slots.find((p) => p.id === out);
  function choose(next: string[]) {
    set(next);
    swap("");
    // Keep the current history entry in sync when a seeded lineup changes.
    const params = new URLSearchParams(location.hash.split("?")[1]);
    if (params.has("five")) {
      params.set("five", next.join(","));
      params.delete("map");
      history.replaceState(history.state, "", "#hub?" + params.toString());
    }
    try {
      sessionStorage.setItem(storageKey, next.join(","));
    } catch {
      /* Keep the draft in memory */
    }
  }
  const bench = data.pool
    .filter((p) => (!full || out) && !ids.includes(p.id))
    .map((p) => {
      const next = out ? ids.map((id) => (id === out ? p.id : id)) : [...ids, p.id];
      const preview = lineup(data, next);
      return {
        ...p,
        next,
        played: preview.shared,
        links: preview.pairs.filter((pair) => pair.key.split("/").includes(p.id)).length,
      };
    });
  if (out) bench.sort((a, b) => b.played.length - a.played.length || b.links - a.links);
  return (
    <div className="squad-builder" data-locked={locked}>
      {night && refresh && <Night games={games} draft={draft} refresh={refresh} locked={locked} />}
      <div className="draft-bar">
        <strong role="status">
          {locked ? "✓ Lineup locked" : full ? "Squad ready" : "Pick your squad"} · {ids.length}/5
        </strong>
        {!locked && (
          <>
            {!!data.recent.length && <button onClick={() => choose(data.recent)}>Last five</button>}
            {!!data.regular.length && <button onClick={() => choose(data.regular)}>Most played</button>}
            <button onClick={() => choose([])}>Clear</button>
          </>
        )}
      </div>
      <div
        className="draft-stage"
        style={{
          backgroundImage: `linear-gradient(180deg,#06152180,#06151eee),url("${mapPhoto(maps[0]?.map ?? "de_ancient")}")`,
        }}
      >
        {Array.from({ length: 5 }, (_, i) => {
          const s = slots[i];
          return s ? (
            <button
              key={s.id}
              disabled={locked}
              aria-pressed={out === s.id}
              aria-label={locked ? s.player.name : "Swap " + s.player.name}
              onClick={() => swap(out === s.id ? "" : s.id)}
            >
              <span>0{i + 1}</span>
              <img {...portrait(s.player)} alt="" />
              <b>{s.player.name}</b>
              <em>
                {out === s.id ? "Swap out" : s.role}
                {night && " · " + formatLeetifyRating(s.base)}
              </em>
            </button>
          ) : (
            <div className="draft-empty" key={i}>
              ＋<em>Slot {i + 1}</em>
            </div>
          );
        })}
      </div>
      <div className="draft-bar">
        <p>
          {locked
            ? "Ready for map veto · local draft"
            : outgoing
              ? "Replacing " + outgoing.player.name + " · current group · " + record(shared)
              : full
                ? "Select a starter to compare swaps."
                : "Pick from the bench or select a starter to swap."}
        </p>
        {out ? (
          <>
            <button onClick={() => choose(ids.filter((id) => id !== out))}>Remove</button>
            <button onClick={() => swap("")}>Cancel</button>
          </>
        ) : (
          full && (
            <>
              <button className={locked ? "" : "draft-cta"} onClick={() => lock(!locked)}>
                {locked ? "Edit lineup" : "Lock lineup"}
              </button>
              <a className={locked ? "draft-cta" : ""} href={"#map-prep?five=" + ids.join(",")}>
                Map veto ↗
              </a>
              {!night && <a href={"#hub?tab=night&five=" + ids.join(",")}>Match Night HQ ↗</a>}
            </>
          )
        )}
      </div>
      {!locked && (!full || out) && (
        <section>
          <small>{out ? "Swap options · most shared games first" : "Bench · select to add"}</small>
          <div className="draft-bench">
            {bench.map((p) => (
              <button
                key={p.id}
                aria-label={
                  (out ? "Bring in " : "Add ") +
                  p.player.name +
                  (p.next.length > 1 ? " · " + record(p.played) + " · " + p.links + " proven duos" : "")
                }
                onClick={() => choose(p.next)}
              >
                <img {...portrait(p.player)} alt="" />
                <span>
                  <b>{p.player.name}</b>
                  {p.next.length > 1 && (
                    <>
                      {record(p.played)}
                      <br />
                      {p.links} proven {p.links === 1 ? "duo" : "duos"}
                    </>
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="draft-grid">
        <section>
          <small>
            {full ? "Exact five" : "Selected group"} · {shared.length} {shared.length === 1 ? "game" : "games"}
          </small>
          <h2>
            {winRate(shared)} <span>wins</span>
          </h2>
          <strong>{record(shared)}</strong>
          <p>
            {ids.length < 2
              ? "Add two or more players to see shared results."
              : shared.length < 3
                ? "Limited history. Check the duos before picking."
                : "Scored matches together across all maps."}
          </p>
        </section>
        <section>
          <small>Map pool · shared games</small>
          {maps.length ? (
            maps.map((m) => (
              <div className="draft-row" key={m.map}>
                <img src={mapPhoto(m.map)} alt="" />
                <b>{formatMapName(m.map)}</b>
                <span>{m.list.length} played</span>
                <strong>{winRate(m.list)}</strong>
              </div>
            ))
          ) : (
            <p>No shared map results yet.</p>
          )}
        </section>
        <section>
          <small>
            Proven duos · {pairs.length} of {(ids.length * (ids.length - 1)) / 2}
          </small>
          {pairs.slice(0, 5).map((p) => (
            <div key={p.key} className="draft-row">
              <b>{p.names}</b>
              <span>{p.list.length} games</span>
              <strong>{winRate(p.list)}</strong>
            </div>
          ))}
          {pairs.length > 5 && (
            <details>
              <summary>Show {pairs.length - 5} more</summary>
              {pairs.slice(5).map((p) => (
                <div key={p.key} className="draft-row">
                  <b>{p.names}</b>
                  <span>{p.list.length} games</span>
                  <strong>{winRate(p.list)}</strong>
                </div>
              ))}
            </details>
          )}
          <p>Duos need 5 shared games. Rates reflect past wins.</p>
        </section>
        <section>
          <small>Role picks · last 20 each</small>
          <div className="draft-row">
            <b>Entry</b>
            {entry?.player.name ?? "—"}
            <span>{entry?.entry.toFixed(1)} duels/game</span>
          </div>
          <div className="draft-row">
            <b>Support</b>
            {support?.player.name ?? "—"}
            <span>{support?.flash.toFixed(1)} flash assists/game</span>
          </div>
          <p>
            Highest opening activity, then flash assists among the rest. Minimum 3 samples. Other slots stay
            flexible.
          </p>
        </section>
        <section>
          <small>Rating shift · together vs last 20</small>
          {slots.map((s) => (
            <div className="draft-row" key={s.id}>
              <b>{s.player.name}</b>
              <strong>{s.delta == null ? "—" : (s.delta > 0 ? "+" : "") + s.delta.toFixed(1)}</strong>
            </div>
          ))}
          <p>Requires 3 rated games together.</p>
        </section>
      </div>
    </div>
  );
}
