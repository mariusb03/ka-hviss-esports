import { identity } from "../data/identity";
import { portrait } from "../data/stage";
import { useBadge } from "../features/ranked";
import {
  BellIcon,
  HouseIcon,
  TrophyIcon,
  CrosshairIcon,
  PlayIcon,
  UsersIcon,
  ShieldIcon,
} from "@phosphor-icons/react";
import Finder from "./Finder";
import "./Navigation.css";

const links = [
  ["home", "Home"],
  ["matches", "Matches"],
  ["highlights", "Highlights"],
  ["teams", "Roster"],
  ["hub", "Team hub"],
];

export default function Navigation({
  active,
  warm,
  profileMenu,
}: {
  profileMenu: boolean;
  active: string;
  warm: (page: string) => void;
}) {
  const viewer = profileMenu ? identity() : undefined;
  const unread = useBadge(active);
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
                onPointerDown={() => warm(page)}
                onFocus={() => warm(page)}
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
          onPointerDown={() => warm("leaderboards")}
          onFocus={() => warm("leaderboards")}
          href="#leaderboards"
          aria-current={active === "leaderboards" ? "page" : undefined}
          aria-label="Leaderboards"
        >
          <TrophyIcon size={20} />
          <span>Leaderboards</span>
        </a>
        <a
          href="#hub?tab=inbox"
          className="inbox-bell"
          aria-label="Notifications"
          title={unread + " unread notifications"}
        >
          <BellIcon size={21} aria-hidden />
          {unread > 0 && <b>{unread > 99 ? "99+" : unread}</b>}
        </a>
        <Finder />
        {profileMenu && (
          <button className="od-user" aria-label="Player and settings" popoverTarget="home-settings">
            {viewer && (
              <span>
                <img {...portrait(viewer)} alt="" />
              </span>
            )}
            <b>{viewer?.name ?? "Settings"} ⌄</b>
          </button>
        )}
      </nav>
    </header>
  );
}
