import { Loading } from "./components/Experience";
import { flushSync } from "react-dom";
import { Component, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import Navigation from "./components/Navigation";
import Page from "./Page";
import { parseRoute } from "./routes";
import { useMatchFeed } from "./data/feeds";
import Footer from "./components/Footer";
import "./Nupix.css";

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

function App() {
  const [view, setView] = useState(currentView);
  const main = useRef<HTMLElement>(null);
  const previousComparison = useRef(false);
  const route = parseRoute(view);
  const feed = useMatchFeed(route.page === "home" || route.page === "matches");
  const comparePage = route.page === "compare";

  useEffect(() => {
    const onNavigate = () => {
      const next = currentView();
      if (
        document.startViewTransition &&
        parseRoute(next).page !== route.page &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        document.startViewTransition(() => flushSync(() => setView(currentView())));
      } else setView(next);
    };
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, [route.page]);

  useEffect(() => {
    const changingPair = previousComparison.current && comparePage;
    previousComparison.current = comparePage;
    if (changingPair) return;
    if (view === "match-list") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view !== "home") main.current?.focus({ preventScroll: true });
  }, [view, comparePage]);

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
      <Navigation active={route.active} />

      <main id="content" ref={main} tabIndex={-1}>
        <PageBoundary key={route.page}>
          <Suspense fallback={<Loading />}>
            <Page route={route} view={view} feed={feed} />
          </Suspense>
        </PageBoundary>
      </main>

      <Footer />
    </>
  );
}

export default App;
