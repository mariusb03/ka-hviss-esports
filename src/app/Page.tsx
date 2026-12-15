import { lazy } from "react";
import type { Route } from "../routes";
import { sharedHighlight } from "../replay/videos";
import type { MatchFeed } from "../data/feeds";
import HomeDashboard from "../components/HomeDashboard";
const Hub = lazy(() => import("../components/Hub"));
const Matches = lazy(() => import("../components/Matches"));
const Team = lazy(() => import("../components/Team"));
const Gallery = lazy(() => import("../components/ClipGallery"));
const Highlights = lazy(() => import("../components/Highlights"));
const Leaderboards = lazy(() => import("../components/Leaderboards"));
const PlayerProfile = lazy(() => import("../components/PlayerProfile"));
const PlayerComparison = lazy(() => import("../components/PlayerComparison"));
const ReplayReview = lazy(() => import("../components/ReplayReview"));
const MatchReview = lazy(() => import("../components/MatchReview"));
const SteamSetup = lazy(() => import("../components/SteamSetup"));
const Collections = lazy(() => import("../components/Collections"));
const MapPrep = lazy(() => import("../components/MapPrep"));
const Playbook = lazy(() => import("../components/Playbook"));
export default function Page({ route, view, feed }: { route: Route; view: string; feed: MatchFeed }) {
  switch (route.page) {
    case "hub":
      return <Hub tab={route.tab} />;
    case "review":
      return <MatchReview key={route.props.id} {...route.props} />;
    case "import":
      return <ReplayReview />;
    case "setup":
      return <SteamSetup key={view} invite={route.invite} />;
    case "map-prep":
      return <MapPrep key={view} initialMap={route.map} />;
    case "playbook":
      return <Playbook key={view} notes={route.notes} initialMap={route.map} shared={route.shared} />;
    case "collections":
      return <Collections id={route.id} share={route.share} />;
    case "compare":
      return <PlayerComparison left={route.left} right={route.right} />;
    case "player":
      return route.player ? (
        <section className="team" aria-label={route.player.name + "’s player report"}>
          <a className="back-link" href="#teams">
            ← Roster
          </a>
          <PlayerProfile key={route.player.steamId} player={route.player} />
        </section>
      ) : (
        <section className="team">
          <h1>Player unavailable</h1>
          <a className="back-link" href="#teams">
            ← Roster
          </a>
        </section>
      );
    case "team":
      return <Team key={view} ratings={route.ratings} />;
    case "leaderboards":
      return <Leaderboards />;
    case "favorites":
      return <Gallery />;
    case "highlights": {
      const clip = route.clip ? (sharedHighlight(route.clip.id, route.clip.key) ?? null) : route.clip;
      return (
        <Highlights
          key={view}
          sharedClip={clip}
          initialMatch={route.match}
          initialMode={route.reverse ? "reverse" : undefined}
        />
      );
    }
    case "home":
      return <HomeDashboard feed={feed} />;
    case "matches":
      return <Matches feed={feed} focusList={view === "match-list"} />;
  }
}
