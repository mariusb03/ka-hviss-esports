import { warmRoute } from "./route-loaders";
import PlayerPicker from "./PlayerPicker";
import { identity, preference } from "../data/identity";

import "../season.css";
import { flushSync } from "react-dom";
import MiniPlayer from "../components/MiniPlayer";
import { Loading } from "../components/Experience";

import { startTransition, Component, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import Navigation from "../components/Navigation";
import Page from "./Page";
import { nextPosition, restorePosition, type MatchPosition } from "./match-position";
import { parseRoute } from "../routes";
import { useMatchFeed } from "../data/feeds";
import Footer from "../components/Footer";
import "../Nupix.css";
import "../components/ui/controls.css";
import "../polish.css";
import "../broadcast.css";
import "../career.css";
import "../edition.css";

function currentView() {
  return location.hash.slice(1) || "home";
}

// A deployment can retire a page chunk while an older tab is still open.
class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section role="alert">
        <h1>This page couldn’t load</h1>
        <button className="surface-button" type="button" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </section>
    );
  }
}

function Entry() {
  const [ready, setReady] = useState(() => Boolean(identity()) || preference() === "spectator");
  return ready ? <App /> : <PlayerPicker done={() => setReady(true)} />;
}

function App() {
  const [view, setView] = useState(currentView);
  const main = useRef<HTMLElement>(null);
  const position = useRef<MatchPosition | undefined>(undefined);
  const previousComparison = useRef(false);
  const route = parseRoute(view);
  const profileMenu = route.page === "home" || route.page === "matches";
  const feed = useMatchFeed(route.page === "home" || route.page === "matches");
  const comparePage = route.page === "compare";

  useEffect(() => {
    const onNavigate = () => {
      const next = currentView();
      position.current = nextPosition(position.current, parseRoute(next));
      const destination = parseRoute(next);
      const carry =
        (destination.page === "player" && main.current?.querySelector(".roster-row")) ||
        (destination.page === "compare" && main.current?.querySelector(".player-comparison"));
      if (
        carry &&
        document.startViewTransition &&
        document.documentElement.dataset.reduce !== "true" &&
        matchMedia("(prefers-reduced-motion:no-preference)").matches
      ) {
        document.startViewTransition(() => {
          if (currentView() === next) flushSync(() => setView(next));
        });
      } else startTransition(() => setView(next));
    };
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);

  const waitingForMatches = route.page === "matches" && feed.loading;
  useEffect(() => {
    const changingPair = previousComparison.current && comparePage;
    previousComparison.current = comparePage;
    if (changingPair) return;
    if (route.page === "matches" && position.current) {
      if (waitingForMatches) return;
      const saved = position.current;
      let stop: (() => void) | undefined;
      const frame = requestAnimationFrame(() => {
        stop = restorePosition(saved);
        position.current = undefined;
      });
      return () => {
        cancelAnimationFrame(frame);
        stop?.();
      };
    }
    if (view === "match-list") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view !== "home") main.current?.focus({ preventScroll: true });
  }, [view, comparePage, route.page, waitingForMatches]);

  return (
    <>
      <a
        className="skip-link"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to content
      </a>
      <div aria-hidden="true" className="radar-field" key={route.page}>
        <i />
        <i />
        <i />
      </div>
      <MiniPlayer />
      <Navigation profileMenu={profileMenu} active={route.active} warm={warmRoute} />

      <main id="content" ref={main} tabIndex={-1}>
        <Suspense fallback={<Loading />}>
          <PageBoundary key={route.page}>
            <Page route={route} view={view} feed={feed} />
          </PageBoundary>
        </Suspense>
      </main>

      <Footer home={profileMenu} />
    </>
  );
}

export default Entry;

if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
