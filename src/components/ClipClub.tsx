import { useState, useEffect } from "react";
import { players } from "../data/players";
import { highlightLibrary, type PublishedHighlight as Clip } from "../replay/videos";
import { highlightClipKey, highlightTitle, isReverseClip } from "../replay/video-format";
import { mapLabel } from "../data/match-format";
function key(c: Clip) {
  return c.matchId + "/" + highlightClipKey(c);
}
function week(c: Clip) {
  return Math.floor((Date.parse(c.finishedAt ?? "") - 345600000) / 604800000);
}
function family(c: Clip) {
  return [c.kind, c.clutch ?? 0, c.kills >= 5 ? 5 : c.kills].join(":");
}
export function Club({ clip }: { clip: Clip }) {
  const [voter, choose] = useState("");
  const [link, show] = useState("");
  const [copied, copy] = useState(false);
  const period = week(clip);
  const choices = highlightLibrary.filter((c) => week(c) === period);
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const votes = new Map<string, Clip>();
  for (const p of players) {
    const pick = choices.find((c) => key(c) === params.get(p.steamId));
    if (pick) votes.set(p.steamId, pick);
  }
  const tally = choices
    .map((c) => ({ c, n: [...votes.values()].filter((v) => v.src === c.src).length }))
    .filter((v) => v.n)
    .sort((a, b) => b.n - a.n);
  const similar = highlightLibrary.filter((c) => family(c) === family(clip)).length;
  const ratio = similar / Math.max(1, highlightLibrary.length);
  const rare =
    ratio <= 0.01 && ((clip.clutch ?? 0) >= 3 || clip.kind === "ninja-defuse" || clip.kills >= 5)
      ? "Mythic"
      : clip.kills >= 5 || ratio < 0.02
        ? "Legendary"
        : ratio < 0.06
          ? "Epic"
          : ratio < 0.15
            ? "Rare"
            : "Common";
  return (
    <div className="club">
      <details>
        <summary data-grade={rare}>
          {rare} · {similar} similar clips
        </summary>
        Frequency across {highlightLibrary.length} published clips with the same type, clutch size and kill count
        (5+ grouped). Aces start at Legendary. Mythic needs an ace, 1v3+ or ninja defuse in the rarest 1%.
      </details>
      {Number.isFinite(period) && (
        <details open={votes.size > 0}>
          <summary>
            Team ballot · {votes.size} {votes.size === 1 ? "vote" : "votes"}
          </summary>
          <p>
            Week of {new Date(period * 604800000 + 345600000).toISOString().slice(0, 10)} UTC. Pass the latest link
            along. Each link contains its own unverified votes and reactions. Separate copies don’t sync.
          </p>
          {tally.map(({ c, n }) => (
            <a key={c.src} href={"#highlights/" + key(c) + "?" + params.toString()}>
              {n === tally[0].n ? "♛ " : ""}
              {c.player} · {highlightTitle(c)} R{c.round} · {n}{" "}
              {players
                .filter((p) => votes.get(p.steamId) === c)
                .map(
                  (p) =>
                    p.name +
                    " " +
                    (["Fire", "Clean", "MVP", "Funny", "Bravo"].find((r) => r === params.get("r" + p.steamId)) ??
                      ""),
                )
                .join(", ")}
            </a>
          ))}
          <select
            aria-label="Voting as"
            value={voter}
            onChange={(e) => {
              choose(e.target.value);
              show("");
            }}
          >
            <option value="">Choose voter</option>
            {players.map((p) => (
              <option key={p.steamId} value={p.steamId}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            disabled={!voter}
            onClick={async () => {
              const next = new URLSearchParams();
              for (const [id, c] of votes) {
                next.set(id, key(c));
                const r = params.get("r" + id);
                if (r && /^(Fire|Clean|MVP|Funny|Bravo)$/.test(r)) next.set("r" + id, r);
              }
              next.set(voter, key(clip));
              next.delete("r" + voter);
              try {
                const r = localStorage.getItem("nupix:reaction:" + clip.src);
                if (r) next.set("r" + voter, r);
              } catch {
                /* no reaction */
              }
              const url = location.href.split("#")[0] + "#highlights/" + key(clip) + "?" + next.toString();
              show(url);
              try {
                await navigator.clipboard.writeText(url);
                copy(true);
              } catch {
                copy(false);
              }
            }}
          >
            Vote & copy updated link
          </button>
          {link && (
            <p role="status">
              {copied ? "Copied · " : ""}
              <a href={link}>Open updated ballot</a>
              <input readOnly aria-label="Ballot link" value={link} onFocus={(e) => e.target.select()} />
            </p>
          )}
        </details>
      )}
    </div>
  );
}
export function History() {
  const [recent, set] = useState<string[]>([]);
  useEffect(() => {
    function read() {
      try {
        const list: unknown = JSON.parse(localStorage.getItem("nupix:watched") ?? "[]");
        if (Array.isArray(list)) set(list);
      } catch {
        /* blocked */
      }
    }
    read();
    window.addEventListener("clip-play", read);
    return () => window.removeEventListener("clip-play", read);
  }, []);
  if (!recent.length) return null;
  return (
    <details className="club">
      <summary>Continue watching · this browser</summary>
      {recent.map((src) => {
        const c = highlightLibrary.find((v) => v.src === src);
        return c ? (
          <a key={src} href={"#highlights/" + key(c) + "?resume=1"}>
            {c.player} · {mapLabel(c.map)} R{c.round} · {highlightTitle(c)}
          </a>
        ) : null;
      })}
      <button
        onClick={() => {
          try {
            for (const key of Object.keys(localStorage))
              if (key.startsWith("watch:/highlight-videos/")) localStorage.removeItem(key);
              else if (key.startsWith("nupix:progress:")) {
                localStorage.removeItem("watch:" + key.slice("nupix:progress:".length));
                localStorage.removeItem(key);
              }
            for (const src of recent) localStorage.removeItem("watch:" + src);
            window.dispatchEvent(new CustomEvent("nupix:progress"));
            localStorage.removeItem("nupix:watched");
          } catch {
            /* blocked */
          }
          window.dispatchEvent(new Event("nupix:history-cleared"));
          set([]);
        }}
      >
        Clear history
      </button>
    </details>
  );
}
export function Mixes({ pick }: { pick: (list: Clip[]) => void }) {
  const mixes: [string, (c: Clip) => boolean][] = [
    ["Clutch collection", (c) => c.kind === "clutch"],
    ["One tap wonders", (c) => c.kind === "one-tap" && !!c.singleShot],
    ["Absolute disasters", isReverseClip],
    ["Five down", (c) => c.kills >= 5],
  ];
  return (
    <div className="pills">
      {mixes.map(([name, test]) => {
        const list = highlightLibrary.filter(test);
        return list.length ? (
          <button key={name} onClick={() => pick(list)}>
            {name} · {list.length}
          </button>
        ) : null;
      })}
    </div>
  );
}
