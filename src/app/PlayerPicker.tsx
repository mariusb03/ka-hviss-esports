import { useEffect, useRef } from "react";
import { players } from "../data/players";
import { portrait } from "../data/stage";
import { rememberPlayer } from "../data/identity";
import "./PlayerPicker.css";

export default function PlayerPicker({ done }: { done: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function choose(id: string) {
    rememberPlayer(id);
    done();
  }
  return (
    <dialog
      ref={ref}
      className="pick-player"
      aria-labelledby="pick-title"
      aria-describedby="pick-note"
      onCancel={(e) => e.preventDefault()}
    >
      <small>Nupix / Lineup</small>
      <h1 id="pick-title">Who are you?</h1>
      <p id="pick-note">Pick your player for personal stats on this device. You can change it in Team Hub.</p>
      <div>
        {players.map((p) => (
          <button key={p.steamId} onClick={() => choose(p.steamId)}>
            <span aria-hidden="true">{p.number}</span>
            <img {...portrait(p)} alt="" />
            <b>{p.name}</b>
          </button>
        ))}
      </div>
      <button onClick={() => choose("spectator")}>I'm a spectator</button>
    </dialog>
  );
}
