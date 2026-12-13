import "./Navigation.css";

const links = [["matches", "Matches"], ["highlights", "Highlights"], ["playbook", "Playbook"], ["leaderboards", "Leaderboards"], ["teams", "Roster"]];

export default function Navigation({ active }: { active: string }) {
  return (
    <header className="site-header">
      <nav className="navigation" aria-label="Main navigation">
        <a className="nupix-brand" href="#home"><img src="/favicon.svg" alt="" />Nupix</a>
        <div className="navigation__links">
          {links.map(([page, label]) => <a href={`#${page}`} key={page}
            aria-current={active === page ? "page" : undefined}>{label}</a>)}
        </div>
      </nav>
    </header>
  );
}
