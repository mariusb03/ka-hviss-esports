import { HouseIcon, TrophyIcon, CrosshairIcon, PlayIcon, UsersIcon, ShieldIcon } from "@phosphor-icons/react";
import Finder from "./Finder";
import "./Navigation.css";

const links = [
  ["home", "Home"],
  ["matches", "Matches"],
  ["highlights", "Highlights"],
  ["teams", "Roster"],
  ["hub", "Team hub"],
];

export default function Navigation({ active }: { active: string }) {
  return (
    <header className="site-header" data-embedded={window.self !== window.top}>
      <nav className="navigation" aria-label="Main navigation">
        <a className="nupix-brand" href="#home" aria-label="Nupix home">
          <img src="/nupix-icon.webp" width="32" height="32" alt="" />
          Nupix
        </a>
        <div className="navigation__links">
          {links.map(([page, label], i) => {
            const Icon = [HouseIcon, CrosshairIcon, PlayIcon, UsersIcon, ShieldIcon][i];
            return (
              <a
                key={page}
                href={"#" + page}
                aria-label={label}
                aria-current={active === page ? "page" : undefined}
              >
                <Icon size={21} aria-hidden />
                {page === "hub" ? "Team" : label}
              </a>
            );
          })}
        </div>
        <a
          className="ranking-link"
          href="#leaderboards"
          aria-current={active === "leaderboards" ? "page" : undefined}
          aria-label="Leaderboards"
        >
          <TrophyIcon size={20} />
          <span>Leaderboards</span>
        </a>
        <Finder />
      </nav>
    </header>
  );
}
