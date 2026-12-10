import { useEffect, useRef, useState } from "react";
import PlayerProfile from "./PlayerProfile";
import RatingHistory from "./RatingHistory";
import { players, type Player } from "../data/players";
import "./Team.css";

export default function Team({ ratings = false }: { ratings?: boolean }) {
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  const selection = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selectedPlayer) detail.current?.focus();
  }, [selectedPlayer]);
  return (
    <section className="team" id="teams" aria-labelledby="roster-title">
      <div className="team__header">
        <div>
          <h2 id="roster-title">Nupix roster</h2>
          <p className="nupix-muted">{players.length} Counter-Strike 2 players</p>
        </div>
        <nav className="view-tabs" aria-label="Roster views">
          <a href="#teams" aria-current={!ratings ? "page" : undefined}>Players</a>
          <a href="#ratings" aria-current={ratings ? "page" : undefined}>Premier history</a>
        </nav>
      </div>
      {ratings ? <RatingHistory /> : <>
        <div className="team__grid">
          {players.map(player => {
            const selected = selectedPlayer?.steamId === player.steamId;
            return <button type="button" className={`player-card${selected ? " player-card--selected" : ""}`}
              aria-pressed={selected} onClick={event => {
                selection.current = event.currentTarget;
                setSelectedPlayer(selected ? null : player);
              }} key={player.steamId}>
              <div className="player-card__image"><img src={player.image} alt="" /></div>
              <div className="player-card__info"><h3>{player.name}</h3></div>
            </button>;
          })}
        </div>
        {selectedPlayer ? <div className="roster-detail" ref={detail} tabIndex={-1} aria-label={`${selectedPlayer.name} profile`}>
          <div className="detail-crumbs">
            <button className="surface-button" type="button" onClick={() => {
              setSelectedPlayer(null);
              selection.current?.focus();
            }}>Close profile</button>
            <a className="back-link" href={`https://steamcommunity.com/profiles/${selectedPlayer.steamId}/`}>Open {selectedPlayer.name} on Steam ↗</a>
          </div>
          <PlayerProfile key={selectedPlayer.steamId} player={selectedPlayer} />
        </div> : <p className="roster-empty">Select a player to see their profile and recent games.</p>}
      </>}
    </section>
  );
}
