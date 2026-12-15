import { useEffect, useState } from "react";
import { players } from "../data/players";
import { questions, settle, target } from "../data/picks";
import { validPlan } from "../data/board";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { ids, members } from "../data/hub";
import { lookupReplayRow } from "../data/extra-match-stats";
import damage from "virtual:nupix-replay-stats";
import { publishedReview } from "../replay/published";
import { normalizeDemoName } from "../replay/review";
type Entry = { owner: string; id: string; ref: string; kind: string; body: string; created: string };
type Room = { enabled: boolean; id?: string; admin?: boolean; items?: Entry[] };
function read(key: string) {
  try {
    const data = JSON.parse(localStorage.getItem("nupix:" + key) ?? "[]");
    if (Array.isArray(data)) return data;
  } catch {
    /* device only */
  }
  return [];
}
const name = (id: string) => players.find((p) => p.steamId === id)?.name ?? "Guest";
export default function RoomView({ games, player }: { games: Game[]; player: string }) {
  const [room, set] = useState<Room>(),
    [msg, say] = useState(""),
    [text, type] = useState(""),
    [busy, lock] = useState(false);
  const [local, save] = useState<Entry[]>(() => read("predictions")),
    [day] = useState(() => new Date().toISOString().slice(0, 10));
  const [first, found] = useState<Record<string, string>>({});
  const [lastSeen, mark] = useState(() => {
    try {
      return localStorage.getItem("nupix:room-seen") ?? "";
    } catch {
      return "";
    }
  });
  const [cutoff, time] = useState(() => Date.now() + 3600000);
  useEffect(() => {
    const t = setInterval(() => time(Date.now() + 3600000), 30000);
    return () => clearInterval(t);
  }, []);
  const [year, season] = useState(day.slice(0, 4));
  const me = room?.id ?? player,
    items = room?.items ?? local;
  const [answers, edit] = useState(["true", player, player, "21", player, "false"]);
  useEffect(() => {
    let active = true;
    fetch("/api/team")
      .then((r) => r.json())
      .then((data) => {
        if (active) set(data?.enabled === true ? data : { enabled: false });
      })
      .catch(() => {
        if (active) set({ enabled: false });
      });
    return () => {
      active = false;
    };
  }, []);
  async function send(kind: string, body = "", ref = crypto.randomUUID() as string, remove?: string) {
    lock(true);
    say("");
    try {
      if (!room?.id) {
        const next = [{ owner: me, id: ref, ref, kind, body, created: new Date().toISOString() }, ...local];
        localStorage.setItem("nupix:predictions", JSON.stringify(next));
        save(next);
        return;
      }
      const r = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, body, ref, remove }),
      });
      if (!r.ok) throw Error();
      set(await r.json());
      type("");
    } catch {
      say("Could not save. Check your connection and duplicate entries.");
    } finally {
      lock(false);
    }
  }
  const picks = items
    .filter((i) => i.kind === "pick" && i.created.startsWith(year))
    .flatMap((i) => {
      try {
        const a = JSON.parse(i.body);
        if (!Array.isArray(a) || a.length !== 6 || !a.every((v) => typeof v === "string")) return [];
        const g = target(games, i.created);
        if (!g) return [{ ...i, a, score: [] as (boolean | undefined)[], g }];
        const k = ids(g).find((x) => damage[x]),
          rows = members(g).map((r) => (k ? lookupReplayRow(r, damage[k]) : undefined));
        const tk = rows.some((r) => r?.teamKills) ? true : rows.length && rows.every(Boolean) ? false : undefined;
        return [{ ...i, a, g, score: settle(g, a, first[g.id], tk) }];
      } catch {
        return [];
      }
    });
  const table = players
    .map((p) => {
      const results = picks
        .filter((i) => i.owner === p.steamId)
        .flatMap((i) => i.score)
        .filter((v) => v != null);
      return { p, n: results.length, pts: results.filter(Boolean).length };
    })
    .filter((x) => x.n)
    .sort((a, b) => b.pts - a.pts);
  async function check(g: Game) {
    try {
      const review = await ids(g).map(publishedReview).find(Boolean)?.();
      for (const d of review?.rounds.flatMap((r) => r.duels) ?? []) {
        const r = members(g).find((x) => normalizeDemoName(x.name) === normalizeDemoName(d.attacker.name));
        if (r) {
          found((old) => ({ ...old, [g.id]: r.steam64_id }));
          return;
        }
      }
      say("No confirmed opening kill available.");
    } catch {
      say("Replay unavailable.");
    }
  }
  const saves = read("favorite-clips").filter((v) => typeof v === "string");
  return (
    <div className="lab">
      <h2>Team room</h2>
      {!room ? (
        "Checking connection…"
      ) : room.id ? (
        <>
          <p>Signed in as {name(me)} · Favorites are private. Posts, votes and plans are visible to teammates.</p>
          <button
            onClick={() => {
              const stamp = items[0]?.created ?? "";
              mark(stamp);
              try {
                localStorage.setItem("nupix:room-seen", stamp);
              } catch {
                /*session*/
              }
            }}
          >
            Mark read · {items.filter((i) => i.owner !== me && i.created > lastSeen).length} new
          </button>
          <button disabled={busy} onClick={() => send("logout")}>
            Sign out
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send("post", text);
            }}
          >
            <input
              aria-label="Team message"
              maxLength={500}
              required
              value={text}
              onChange={(e) => type(e.target.value)}
            />
            <button disabled={busy}>Post</button>
          </form>
          {read("plans-v1")
            .filter(validPlan)
            .map((p, i) => (
              <button key={i} onClick={() => send("plan", JSON.stringify(p))}>
                Share {p.title || p.map}
              </button>
            ))}
          {items
            .filter((i) => i.kind !== "pick" && i.kind !== "vote")
            .map((i) => (
              <p key={i.id}>
                {name(i.owner)} · {new Date(i.created).toLocaleDateString()} ·{" "}
                {i.kind === "plan" ? (
                  <a href={"#playbook?board=" + encodeURIComponent(i.body)}>Open tactic</a>
                ) : i.kind === "save" ? (
                  <a href={"#highlights/" + i.ref}>Saved clip ↗</a>
                ) : (
                  i.body
                )}
                {i.kind === "post" && (
                  <button
                    disabled={busy || items.some((v) => v.kind === "vote" && v.owner === me && v.ref === i.id)}
                    onClick={() => send("vote", "★", i.id)}
                  >
                    ★ {items.filter((v) => v.ref === i.id && v.kind === "vote").length}
                  </button>
                )}
                {(room.admin || i.owner === me) && (
                  <button disabled={busy} onClick={() => send("", "", "", i.id)}>
                    Remove
                  </button>
                )}
              </p>
            ))}
          {saves
            .filter((v) => !items.some((i) => i.kind === "save" && v === i.ref))
            .map((v) => (
              <button key={v} onClick={() => send("save", "★", v)}>
                Back up {v}
              </button>
            ))}
          <button
            onClick={() => {
              try {
                localStorage.setItem(
                  "nupix:favorite-clips",
                  JSON.stringify([
                    ...new Set([...saves, ...items.filter((i) => i.kind === "save").map((i) => i.ref)]),
                  ]),
                );
                say("Favorites merged on this device.");
              } catch {
                say("Storage unavailable.");
              }
            }}
          >
            Restore favorites
          </button>
        </>
      ) : (
        <p>
          Practice on this device as {name(me)}. <a href="#hub">Change player</a>{" "}
          {room.enabled ? (
            <a href="/api/team?login=1">Sign in through Steam for team play ↗</a>
          ) : (
            "Team sync is offline."
          )}
        </p>
      )}
      <p role="status">{msg}</p>
      <h3>Prediction league</h3>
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
            void send("pick", JSON.stringify(answers), day);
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
            {room?.id ? "Team entry" : "Practice · this device only"} · If locked now, games finishing from
            approximately {new Date(cutoff).toLocaleString()} local time qualify.
          </p>
          <button disabled={busy || !room}>Lock picks</button>
        </form>
      )}
      <label>
        Season{" "}
        <select value={year} onChange={(e) => season(e.target.value)}>
          {[...new Set([day, ...items.map((i) => i.created)].map((d) => d.slice(0, 4)))].map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </label>
      {table.map(({ p, pts, n }) => (
        <p key={p.steamId}>
          {p.name} · {pts} / {n} points
        </p>
      ))}
      {picks.map((i) => (
        <details key={i.id}>
          <summary>
            {name(i.owner)} · {i.created.slice(0, 10)} · {i.g?.map ?? "Pending"}
          </summary>
          {questions.map((q, j) => (
            <p key={q}>
              {q} · {players.find((p) => p.steamId === i.a[j])?.name ?? i.a[j]} ·{" "}
              {i.score[j] == null ? "—" : i.score[j] ? "✓" : "×"}
            </p>
          ))}
          {i.g && i.score[4] == null && <button onClick={() => check(i.g)}>Check replay for first kill</button>}
        </details>
      ))}
    </div>
  );
}
