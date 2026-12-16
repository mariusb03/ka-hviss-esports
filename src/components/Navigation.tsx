import ScrollRow from "./ScrollRow";
import Finder from "./Finder";
import "./Navigation.css";

const links = [
  ["matches", "Matches"],
  ["highlights", "Highlights"],
  ["leaderboards", "Leaderboards"],
  ["teams", "Roster"],
];

export default function Navigation({ active }: { active: string }) {
  return (
    <header className="site-header">
      <nav className="navigation" aria-label="Main navigation">
        <a
          className="nupix-brand"
          href="#home"
          aria-label="Nupix home"
          aria-current={active === "home" ? "page" : undefined}
        >
          <img src="/nupix-icon.webp" width="32" height="32" alt="" />
          Nupix
        </a>
        <Finder />
        <a className="hub-link" href="#hub" aria-current={active === "hub" ? "page" : undefined}>
          Team hub ↗
        </a>
        <ScrollRow subject="navigation" className="navigation__links">
          {links.map(([page, label]) => (
            <a href={`#${page}`} key={page} aria-current={active === page ? "page" : undefined}>
              {label}
            </a>
          ))}
        </ScrollRow>
      </nav>
    </header>
  );
}
