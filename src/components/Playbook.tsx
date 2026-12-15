import Whiteboard from "./Whiteboard";
import { highlightLibrary } from "../replay/videos";
import { publishedReview } from "../replay/published";
import { highlightTitle } from "../replay/video-format";
import { useState } from "react";
import { mapLabel } from "../data/match-format";
import { decodeLibraryItem, playSites } from "../data/team-library";
import { useTeamLibrary } from "../data/use-team-library";
import { ReplayEntryCard } from "./ReplayEntry";
import "./TeamReview.css";

export default function Playbook({
  initialMap,
  notes,
  shared,
}: {
  initialMap: string;
  notes: boolean;
  shared: string | null;
}) {
  const examples = highlightLibrary
    .filter((c) => publishedReview(c.matchId))
    .filter((c, i, a) => a.findIndex((x) => x.map === c.map) === i)
    .slice(0, 3);
  const items = useTeamLibrary();
  const [map, setMap] = useState(initialMap);
  const [last] = useState(() => {
    try {
      return localStorage.getItem("nupix:last-round");
    } catch {
      return null;
    }
  });
  const [search, query] = useState(""),
    [round, filter] = useState("");
  const [site, setSite] = useState("");
  const sharedPlay = decodeLibraryItem(shared);
  const available = items
    .filter((item) => item.kind !== "collection")
    .filter((item) => item.kind === (notes ? "note" : "play"));
  const maps = [...new Set(available.map((item) => item.point.map).concat(map ? [map] : []))].sort();
  const filtered = available.filter(
    (item) =>
      (!notes ||
        ((!round || item.point.round === +round) && item.text.toLowerCase().includes(search.toLowerCase()))) &&
      (!map || item.point.map === map) &&
      (!site || (item.kind === "play" && item.site === site)),
  );
  if (notes)
    filtered.sort(
      (a, b) =>
        a.point.matchId.localeCompare(b.point.matchId) || a.point.round - b.point.round || a.point.ms - b.point.ms,
    );
  const groups = new Map<string, typeof filtered>();
  for (const item of filtered) {
    const heading = item.kind === "play" ? `${mapLabel(item.point.map)} · ${item.site}` : mapLabel(item.point.map);
    const group = groups.get(heading);
    if (group) group.push(item);
    else groups.set(heading, [item]);
  }

  return (
    <section className="review-library" aria-labelledby="playbook-title">
      <header className="review-library__heading">
        <h1 id="playbook-title">Playbook</h1>
        <p>
          Save useful rounds and review notes from the 2D replay. Your items stay in this browser and can be shared
          by link.
        </p>
      </header>
      <nav className="view-tabs" aria-label="Playbook sections">
        <a href="#playbook" aria-current={!notes ? "page" : undefined}>
          Plays
        </a>
        <a href="#playbook?view=notes" aria-current={notes ? "page" : undefined}>
          Review notes
        </a>
      </nav>
      {!notes && <Whiteboard />}
      {notes && (
        <div className="pills">
          {last && /^[\da-f-]{36}\/rounds\/\d+$/i.test(last) && (
            <a href={"#review-" + last}>Last replay round ↗</a>
          )}
          <input
            aria-label="Player or note text"
            placeholder="Name or text in notes"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <input
            type="number"
            min={1}
            placeholder="Round"
            aria-label="Filter notes by round"
            value={round}
            onChange={(e) => filter(e.target.value)}
          />
        </div>
      )}
      {shared &&
        (sharedPlay?.kind === "play" ? (
          <section className="review-library__shared" aria-label="Shared play">
            <h2>Shared play</h2>
            <ReplayEntryCard item={sharedPlay} shared />
          </section>
        ) : (
          <p role="alert">This shared play link is incomplete or invalid.</p>
        ))}
      {available.length > 0 && (
        <div className="review-filters" aria-label="Filter saved entries">
          <label>
            Map
            <select value={map} onChange={(event) => setMap(event.target.value)}>
              <option value="">All maps</option>
              {maps.map((name) => (
                <option key={name} value={name}>
                  {mapLabel(name)}
                </option>
              ))}
            </select>
          </label>
          {!notes && (
            <label>
              Site or area
              <select value={site} onChange={(event) => setSite(event.target.value)}>
                <option value="">All areas</option>
                {playSites.map((area) => (
                  <option key={area}>{area}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <section className="review-library__items" aria-label={notes ? "Saved notes" : "Saved plays"}>
        {groups.size ? (
          [...groups].map(([heading, entries]) => (
            <section className="review-library__group" key={heading} aria-label={heading}>
              <h2>{heading}</h2>
              {entries.map((item) => (
                <ReplayEntryCard key={item.id} item={item} />
              ))}
            </section>
          ))
        ) : (
          <p className="review-library-card">
            {available.length
              ? "No saved entries match those filters."
              : notes
                ? "Open a 2D replay and choose Add note at the moment you want to discuss."
                : "Open a 2D replay and choose Save play to keep an execute, retake, or utility setup."}
          </p>
        )}
      </section>
      {examples.length > 0 && (
        <section className="play-examples">
          <h3>Study a team round</h3>
          {examples.map((c) => (
            <a key={c.matchId} href={"#review-" + c.matchId + "/rounds/" + c.round}>
              {mapLabel(c.map)} · R{c.round} · {c.player} · {highlightTitle(c)} ↗
            </a>
          ))}
        </section>
      )}
      <a className="back-link" href="#match-list">
        ← Recent matches
      </a>
    </section>
  );
}
