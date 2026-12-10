import { useEffect, useState } from "react";
import "./Navigation.css";

const links = [["#matches", "Matches"], ["#teams", "Roster"], ["#replays", "Replays"], ["#about", "About"]];

function activePage() {
  return location.hash.startsWith("#review-") ? "#replays" : location.hash || "#matches";
}

export default function Navigation() {
  const [active, setActive] = useState(activePage);
  useEffect(() => {
    const update = () => setActive(activePage());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return (
    <header className="site-header">
      <nav className="navigation" aria-label="Main navigation">
        <a className="nupix-brand" href="#home"><img src="/favicon.svg" alt="" />Nupix</a>
        <div className="navigation__links">
          {links.map(([href, label]) => <a href={href} key={href}
            aria-current={active === href ? "location" : undefined}>{label}</a>)}
        </div>
      </nav>
    </header>
  );
}
