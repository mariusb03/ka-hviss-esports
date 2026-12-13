import { useEffect, useRef, useState } from "react";
import Navigation from "./components/Navigation";
import Hero from "./components/Hero";
import Matches from "./components/Matches";
import Team from "./components/Team";
import Highlights from "./components/Highlights";
import Leaderboards from "./components/Leaderboards";
import PlayerProfile from "./components/PlayerProfile";
import PlayerComparison from "./components/PlayerComparison";
import ReplayReview from "./components/ReplayReview";
import MatchReview from "./components/MatchReview";
import SteamSetup from "./components/SteamSetup";
import Collections from "./components/Collections";
import MapPrep from "./components/MapPrep";
import Playbook from "./components/Playbook";
import Footer from "./components/Footer";
import { sharedHighlight } from "./replay/videos";
import { players } from "./data/players";
import "./Nupix.css";

function currentView() {
  return location.hash.slice(1) || "home";
}

function App() {
  const [view, setView] = useState(currentView);
  const main = useRef<HTMLElement>(null);
  const previousComparison = useRef(false);
  const [path, query] = view.split("?", 2);
  const review = /^review-([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})(?:\/(stats|duels|rounds|highlights)(?:\/(\d+|reverse))?)?$/.exec(path.toLowerCase());
  const params = new URLSearchParams(query);
  const at = params.get("at");
  const highlightRound = params.get("round");
  const isShared = view.startsWith("highlights/");
  const highlightFilters = view.startsWith("highlights?") ? new URLSearchParams(view.slice("highlights?".length)) : undefined;
  const shared = /^highlights\/([\da-f-]{36})\/(\d+-\d+(?:-\d+)?)$/i.exec(view);
  const clip = shared ? sharedHighlight(shared[1].toLowerCase(), shared[2]) ?? null : isShared ? null : undefined;
  const highlightsPage = isShared || highlightFilters || view === "highlights" || view === "replays";
  const playerPage = view.startsWith("player/");
  const player = playerPage ? players.find(item => item.steamId === view.slice("player/".length)) : undefined;
  const comparePage = view === "compare" || view.startsWith("compare/");
  const [, leftId, rightId] = comparePage ? view.split("/") : [];
  const left = players.find(item => item.steamId === leftId) ?? players[0];
  const right = players.find(item => item.steamId === rightId && item !== left) ?? players.find(item => item !== left);
  const active = comparePage || playerPage || view === "teams" || view === "ratings" || path === "steam-setup" ? "teams"
    : path === "playbook" ? path : view === "leaderboards" ? view : highlightsPage || path === "collections" ? "highlights" : "matches";

  useEffect(() => {
    const onNavigate = () => setView(currentView());
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);

  useEffect(() => {
    const changingPair = previousComparison.current && comparePage;
    previousComparison.current = comparePage;
    if (changingPair) return;
    if (view === "match-list") {
      const list = document.getElementById("match-list");
      list?.scrollIntoView({ block: "start", behavior: "instant" });
      list?.focus({ preventScroll: true });
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view !== "home") main.current?.focus({ preventScroll: true });
  }, [view, comparePage]);

  return (
    <>
      <a className="skip-link" href="#content" onClick={event => {
        event.preventDefault();
        main.current?.focus();
      }}>Skip to content</a>
      <Navigation active={active} />

      <main id="content" ref={main} tabIndex={-1}>
        {review ? <MatchReview key={review[1]} id={review[1]}
          tab={review[2] === "stats" || review[2] === "duels" || review[2] === "rounds" || review[2] === "highlights" ? review[2] : "overview"}
          round={review[2] === "rounds" && review[3] ? Number(review[3]) : undefined}
          reverse={review[2] === "highlights" && review[3] === "reverse"}
          player={params.get("player") ?? undefined}
          highlightRound={highlightRound && /^\d{1,3}$/.test(highlightRound) ? Number(highlightRound) : undefined}
          startMs={at && /^\d{1,9}$/.test(at) ? Number(at) : undefined}
          sharedNote={params.get("note") ?? undefined} />
          : view === "import" ? <ReplayReview />
          : path === "steam-setup" ? <SteamSetup key={view} invite={params.get("key")} />
          : path === "map-prep" ? <MapPrep initialMap={params.get("map") ?? undefined} />
          : path === "playbook" ? <Playbook key={view} notes={params.get("view") === "notes"} initialMap={params.get("map") ?? ""} shared={params.get("share")} />
          : path === "collections" ? <Collections id={params.get("id")} share={params.get("share")} />
          : comparePage && right ? <PlayerComparison left={left} right={right} />
          : playerPage ? (player ? <section className="team" aria-label={`${player.name}’s player report`}>
            <a className="back-link" href="#teams">← Roster</a>
            <PlayerProfile key={player.steamId} player={player} />
          </section> : <section className="team"><h1>Player unavailable</h1><a className="back-link" href="#teams">← Roster</a></section>)
          : view === "teams" || view === "ratings" ? <Team key={view} ratings={view === "ratings"} />
          : view === "leaderboards" ? <Leaderboards />
          : highlightsPage ? <Highlights key={view} sharedClip={clip} initialMatch={highlightFilters?.get("match") ?? ""}
            initialMode={highlightFilters?.get("view") === "reverse" ? "reverse" : undefined} />
          : <><Hero /><Matches /></>}
      </main>

      <Footer />
    </>
  );
}

export default App;
