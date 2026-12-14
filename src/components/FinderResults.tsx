import { useState, useRef, useEffect } from "react";
import { players } from "../data/players";
import { loadTeamHistory } from "../data/team-history";
import { formatMapName } from "../data/match-format";
import { highlightLibrary } from "../replay/videos";
import { highlightClipKey, highlightTitle } from "../replay/video-format";
type Item = { label: string; href: string };
const people = players.map((p) => ({ label: "Player · " + p.name, href: "#player/" + p.steamId }));
const clips = highlightLibrary.map((c) => ({
  label: "Clip · " + c.player + " · " + highlightTitle(c) + " · " + formatMapName(c.map) + " R" + c.round,
  href: "#highlights/" + c.matchId + "/" + highlightClipKey(c),
}));
export default function FinderResults({ close }: { close: () => void }) {
  const [query, type] = useState(""),
    [index, move] = useState(0);
  const [games, setGames] = useState<Item[]>([]),
    [status, report] = useState("Loading matches…");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const controller = new AbortController();
    loadTeamHistory(controller.signal)
      .then(({ matches }) => {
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
        report("");
      })
      .catch(() => {
        if (!controller.signal.aborted) report("Match history unavailable");
      });
    return () => controller.abort();
  }, []);
  const words = query.trim().toLowerCase().split(/\s+/);
  const list = [people, games, clips].flatMap((group) =>
    group.filter((item) => words.every((word) => item.label.toLowerCase().includes(word))).slice(0, 8),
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
              location.hash = list[index].href;
              close();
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
            {item.label}
          </a>
        ))}
      </div>
      {!status && !list.length && <p>No results. Try a map or nickname.</p>}
    </div>
  );
}
