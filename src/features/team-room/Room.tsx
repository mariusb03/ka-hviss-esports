import PracticeBallot from "./PracticeBallot";
import { Ballot } from "./Ballot";
import type { TeamHistory } from "../../data/team-history";
import { useState } from "react";
import { players } from "../../data/players";
import { validPlan } from "../../data/board";
import { readDevicePlans } from "./room-storage";
import PredictionLeague from "./PredictionLeague";
import { useTeamRoom } from "./useTeamRoom";

const name = (id: string) => players.find((p) => p.steamId === id)?.name ?? "Guest";
export default function RoomView({ history, player }: { history?: TeamHistory; player: string }) {
  const [text, type] = useState("");
  const {
    room,
    me,
    items,
    favorites,
    busy,
    message,
    setMessage,
    lastSeen,
    markRead,
    restoreFavorites,
    submit,
    remove,
  } = useTeamRoom(player, () => type(""));
  return (
    <div className="lab room-feed">
      <h2>{room?.id ? "Team chat" : "Team room"}</h2>
      {!room ? (
        "Checking connection…"
      ) : room.id ? (
        <>
          <p>Signed in as {name(me)} · Favorites are private. Posts, votes and plans are visible to teammates.</p>
          {history && (
            <Ballot
              key={location.hash}
              games={history.matches}
              me={me}
              items={items}
              busy={busy}
              submit={submit}
              remove={remove}
            />
          )}
          <button onClick={markRead}>
            Mark read · {items.filter((i) => i.owner !== me && i.created > lastSeen).length} new
          </button>
          <button disabled={busy} onClick={() => submit("logout")}>
            Sign out
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit("post", text);
            }}
          >
            <input
              placeholder="Message your team"
              aria-label="Team message"
              maxLength={500}
              required
              value={text}
              onChange={(e) => type(e.target.value)}
            />
            <button disabled={busy}>Post</button>
          </form>
          {readDevicePlans()
            .filter(validPlan)
            .map((p, i) => (
              <button key={i} disabled={busy} onClick={() => submit("plan", JSON.stringify(p))}>
                Share {p.title || p.map}
              </button>
            ))}
          {items
            .filter((i) => i.kind !== "pick" && i.kind !== "vote")
            .map((i) => (
              <p key={i.id}>
                {name(i.owner)} · {new Date(i.created).toLocaleDateString()} ·{" "}
                {i.kind === "plan" ? (
                  <span>Archived tactic</span>
                ) : i.kind === "save" ? (
                  <a href={"#highlights/" + i.ref}>Saved clip ↗</a>
                ) : (
                  i.body
                )}
                {i.kind === "post" && (
                  <button
                    disabled={busy || items.some((v) => v.kind === "vote" && v.owner === me && v.ref === i.id)}
                    onClick={() => submit("vote", "★", i.id)}
                  >
                    ★ {items.filter((v) => v.ref === i.id && v.kind === "vote").length}
                  </button>
                )}
                {(room.admin || i.owner === me) && (
                  <button disabled={busy} onClick={() => remove(i.id)}>
                    Remove
                  </button>
                )}
              </p>
            ))}
          {favorites
            .filter((v) => !items.some((i) => i.kind === "save" && v === i.ref))
            .map((v) => (
              <button key={v} disabled={busy} onClick={() => submit("save", "★", v)}>
                Back up {v}
              </button>
            ))}
          <button onClick={restoreFavorites}>Restore favorites</button>
        </>
      ) : (
        <p>
          Practice on this device as {name(me)}. <a href="#hub?tab=overview">Change player</a>{" "}
          {room.enabled ? (
            <a href="/api/team?login=1">Sign in through Steam for team play ↗</a>
          ) : (
            "Team sync is offline."
          )}
        </p>
      )}
      {room && !room.id && history && <PracticeBallot key={location.hash} history={history} me={me} />}
      <p role="status">{message}</p>
      <PredictionLeague
        history={history}
        items={items}
        me={me}
        player={player}
        ready={!!room}
        authenticated={!!room?.id}
        busy={busy}
        submit={(body, day) => submit("pick", body, day)}
        onMessage={setMessage}
      />
    </div>
  );
}
