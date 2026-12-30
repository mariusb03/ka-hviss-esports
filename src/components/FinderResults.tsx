import { useState, useRef, useEffect } from "react";
import { players } from "../data/players";
import { loadTeamHistory } from "../data/team-history";
import { formatMapName } from "../data/match-format";
import { highlightLibrary } from "../replay/videos";
import { highlightClipKey, highlightTitle } from "../replay/video-format";
type Item = { label: string; href: string };
let previous = "";
const tools = Object.entries({
  squad: "Team Hub · squad challenges",
  arcade: "Arcade",
  tv: "Nupix TV",
  weekly: "Weekly magazine",
  awards: "Season awards",
  builder: "Squad Builder",
  chemistry: "Chemistry",
  maps: "Tactical Map Room · Heatmaps",
  studio: "Studio",
  wrapped: "Wrapped",
  replays: "Replay desk",
}).map(([id, title]) => ({ label: "Tool · " + title, href: "#hub?tab=" + id }));
const people = players.map((p) => ({ image: p.image, label: "Player · " + p.name, href: "#player/" + p.steamId }));
const clips = highlightLibrary.map((c) => ({
  image: players.find((p) => p.name === c.player)?.image,
  label:
    "Clip · " +
    c.player +
    " · " +
    highlightTitle(c) +
    " · " +
    formatMapName(c.map) +
    " R" +
    c.round +
    (c.finishedAt ? " · " + c.finishedAt.slice(0, 10) : ""),
  href: "#highlights/" + c.matchId + "/" + highlightClipKey(c),
}));
export default function FinderResults({ close }: { close: () => void }) {
  const [query, type] = useState(previous),
    [index, move] = useState(0);
  const [games, setGames] = useState<Item[]>([]),
    [status, report] = useState("Loading matches…");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const controller = new AbortController();
    loadTeamHistory(controller.signal)
      .then(({ matches, incomplete }) => {
        setGames(
          matches.map((m) => ({
            label:
              "Match · " +
              formatMapName(m.map) +
              " " +
              (m.teamScore?.join("–") ?? "") +
              " · " +
              m.finishedAt.slice(0, 10),
            href: "#review-" + m.id,
          })),
        );
        report(incomplete ? "Incomplete match history" : "");
      })
      .catch(() => {
        if (!controller.signal.aborted) report("Match history unavailable");
      });
    return () => controller.abort();
  }, []);
  const words = query.trim().toLowerCase().split(/\s+/);
  const list = [people, tools, games, clips].flatMap((group, g) =>
    group
      .filter((item) => words.every((word) => item.label.toLowerCase().includes(word)))
      .slice(0, 8)
      .map((item) => ({ ...item, g })),
  );
  useEffect(() => {
    document.getElementById("hit-" + index)?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  return (
    <div>
      <header>
        <input
          ref={input}
          aria-label="Search players, matches and clips"
          placeholder="Player, map, date or clip…"
          value={query}
          onChange={(e) => {
            previous = e.target.value;
            type(e.target.value);
            move(0);
          }}
          role="combobox"
          aria-expanded="true"
          aria-controls="hits"
          aria-activedescendant={list[index] ? "hit-" + index : undefined}
          onKeyDown={(e) => {
            if (!list.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              close();
              location.hash = list[index].href;
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move((index + list.length + (e.key === "ArrowDown" ? 1 : -1)) % list.length);
            }
          }}
        />
        <button className="surface-button" onClick={close}>
          Close
        </button>
      </header>
      <small>↑ ↓ Choose · Enter Open · Esc Close</small>
      {status && <small>{status}</small>}
      <div id="hits" role="listbox" aria-label="Search results">
        {list.map((item, i) => (
          <a
            role="option"
            tabIndex={-1}
            id={"hit-" + i}
            aria-selected={index === i}
            href={item.href}
            key={item.href}
            onClick={close}
          >
            {list[i - 1]?.g !== item.g && (
              <small className="search-group">
                {["Players", "Tools", "Matches", "Clips"][item.g]} · {list.filter((v) => v.g === item.g).length}{" "}
                shown
              </small>
            )}
            <span className="search-hit">
              {"image" in item && typeof item.image === "string" && (
                <img src={item.image} alt="" width="34" height="34" loading="lazy" />
              )}
              {item.label}
            </span>
          </a>
        ))}
      </div>
      {!status && !list.length && <p>No results. Try a map or nickname.</p>}
    </div>
  );
}
