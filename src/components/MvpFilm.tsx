import { useState } from "react";
import { players } from "../data/players";
import { portrait } from "../data/stage";
import type { ScoreboardPlayer } from "../data/match-scoreboard";
import { restoreVolume, rememberVolume } from "../replay/volume";
export function MvpFilm({ rows }: { rows: ScoreboardPlayer[] }) {
  const [selected, select] = useState("");
  if (!rows.length || rows.some((p) => p.mvps == null)) return null;
  const most = Math.max(...rows.map((p) => p.mvps!));
  const winners = players.filter((p) => rows.some((r) => r.steam64_id === p.steamId && r.mvps === most));
  if (most <= 0 || !winners.length) return null;
  const pick = winners.find((p) => p.steamId === selected);
  return (
    <section className="mvp-film" aria-label="Round MVP">
      <span className="mvp-stamp" aria-hidden="true">
        MVP
      </span>
      <div>
        <small>
          ★ NUPIX · {most} ROUND MVP{most === 1 ? "" : "S"} {winners.length > 1 ? "· TIED" : ""}
        </small>
        <h2>{winners.map((p) => p.name).join(" & ")}</h2>
        {winners.map((p) => (
          <button className="surface-button" key={p.steamId} onClick={() => select(pick === p ? "" : p.steamId)}>
            {pick === p ? "Close video" : "▶ Watch " + p.name}
          </button>
        ))}
      </div>
      {pick ? (
        <video
          key={pick.steamId}
          controls
          autoPlay
          playsInline
          ref={restoreVolume}
          onVolumeChange={(e) => rememberVolume(e.currentTarget)}
          aria-label={pick.name + " MVP"}
          src={pick.image.replace("/players/", "/mvp/").replace(".webp", ".mp4")}
        />
      ) : (
        <img {...portrait(winners[0])} alt="" />
      )}
    </section>
  );
}
