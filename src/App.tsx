import { useEffect, useRef, useState } from "react";
import Navigation from "./components/Navigation";
import Hero from "./components/Hero";
import Team from "./components/Team";
import Matches from "./components/Matches";
import ReplayReview from "./components/ReplayReview";
import About from "./components/About";
import Footer from "./components/Footer";
import "./Nupix.css";

function currentView() {
  return location.hash.slice(1) || "home";
}

function App() {
  const [view, setView] = useState(currentView);
  const main = useRef<HTMLElement>(null);
  const reviewId = /^review-([\da-f-]{36})$/i.exec(view)?.[1];
  const active = reviewId || view === "import" ? "replays"
    : view === "ratings" ? "teams" : view === "home" ? "matches" : view;

  useEffect(() => {
    const onNavigate = () => setView(currentView());
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view !== "home") main.current?.focus({ preventScroll: true });
  }, [view]);

  return (
    <>
      <a className="skip-link" href="#content" onClick={event => {
        event.preventDefault();
        main.current?.focus();
      }}>Skip to content</a>
      <Navigation active={active} />

      <main id="content" ref={main} tabIndex={-1}>
        {reviewId ? <ReplayReview key={reviewId} id={reviewId} />
          : view === "import" ? <ReplayReview />
          : view === "replays" ? <Matches key="replays" replayLibrary />
          : view === "teams" || view === "ratings" ? <Team key={view} ratings={view === "ratings"} />
          : view === "about" ? <About />
          : <>{view === "home" && <Hero />}<Matches key="matches" /></>}
      </main>

      <Footer />
    </>
  );
}

export default App;
