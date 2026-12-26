import { useEffect, useState } from "react";
import { rosterForm } from "../data/career";
import { digestLinks } from "../data/dashboard";
import { row, weekStart } from "../data/hub";
import { portrait } from "../data/stage";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import dashboard from "virtual:nupix-dashboard-archive";

const digestClips = digestLinks(dashboard.digestClips);

function read(key: string) {
  try {
    return localStorage.getItem("nupix:" + key) ?? "";
  } catch {
    return "";
  }
}
export default function Digest() {
  const { data } = useResource(loadTeamHistory);
  const [today] = useState(() => new Date());
  const [before] = useState(() => read("visit"));
  const [seen] = useState(() => new Set(read("seen-clips").split("|")));
  const [last] = useState(() => read("latestAward"));
  const [clear, mark] = useState(false);
  useEffect(() => {
    if (data?.live && !data.incomplete)
      try {
        localStorage.setItem("nupix:visit", today.toISOString());
        localStorage.setItem("nupix:seen-clips", digestClips.map((clip) => clip.src).join("|"));
      } catch {
        /* disabled */
      }
  }, [data, today]);
  if (!data) return null;
  const matches = data.matches;
  const fresh = matches.filter((g) => before && g.finishedAt > before);
  const clips = digestClips.filter((clip) => before && !seen.has(clip.src));
  const anniversary = matches.find(
    (m) =>
      m.finishedAt.slice(5, 10) === today.toISOString().slice(5, 10) &&
      m.finishedAt.slice(0, 4) !== today.toISOString().slice(0, 4),
  );
  const roster = rosterForm(matches);
  const star = rosterForm(matches.filter((g) => g.finishedAt >= weekStart(today)))
    .filter((r) => r.avg != null)
    .sort((a, b) => b.avg! - a.avg!)[0];
  const pace = roster
    .map((p) => {
      const kills = p.played.reduce((n, g) => n + (row(g, p.steamId)?.total_kills ?? 0), 0);
      return { p, kills, left: 100 - (kills % 100) };
    })
    .sort((a, b) => a.left - b.left)[0];
  const records = roster.filter(
    (p) =>
      p.ratings.length >= 2 &&
      p.ratings[0].g.finishedAt > before &&
      p.ratings.slice(1).every((v) => v.v < p.ratings[0].v),
  );
  return (
    <details className="career digest">
      <summary>
        Team updates ·{" "}
        {clear
          ? "Read"
          : before
            ? fresh.length + " games · " + clips.length + " clips since last visit"
            : "Latest activity"}
      </summary>
      {star && (
        <a className="week-star" href={"#player/" + star.steamId}>
          <img {...portrait(star)} alt="" />
          This week · {star.name} · {star.avg!.toFixed(2)} mean Leetify ({star.ratings.length})
        </a>
      )}
      {pace && (
        <p>
          {pace.p.name} needs {pace.left} more recorded kills for {(pace.kills + pace.left).toLocaleString()}.
        </p>
      )}
      {last && <p>Latest badge on this browser · {last}</p>}
      {anniversary && (
        <a href={"#review-" + anniversary.id}>On this day · {anniversary.finishedAt.slice(0, 10)} ↗</a>
      )}
      {!clear && (
        <>
          {records.map((p) => (
            <a key={p.steamId} href={"#review-" + p.ratings[0].g.id}>
              {p.name} · personal Leetify record ↗
            </a>
          ))}
          {fresh.slice(0, 5).map((g) => (
            <a key={g.id} href={"#review-" + g.id}>
              {g.map} · {g.teamScore?.join("–")} ↗
            </a>
          ))}
          {clips.slice(0, 4).map((c) => (
            <a key={c.src} href={c.href}>
              {c.title} ↗
            </a>
          ))}
          <button onClick={() => mark(true)}>Dismiss updates</button>
        </>
      )}
      <small>
        Based on match dates and published clips ·{" "}
        {data.incomplete ? "Incomplete match history" : data.live ? "Latest feed" : "Saved history"}
      </small>
    </details>
  );
}
