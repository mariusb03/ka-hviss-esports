import { readMatchIds, latestRecord, personalDigest, unreadMatches } from "../data/home-digest";
import { formatMapName, formatDate } from "../data/match-format";
import type { Player } from "../data/players";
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
export default function Digest({ player }: { player?: Player }) {
  const { data, error, retry } = useResource(loadTeamHistory);
  const [today] = useState(() => new Date());
  const [before] = useState(() => read("visit"));
  const [snapshot] = useState(() => read("digest-v2"));
  const [known, watched] = snapshot.split("\n");
  const [seen] = useState(() => new Set((watched ?? read("seen-clips")).split("|")));
  const [last] = useState(() => read("latestAward"));
  const [limit, more] = useState(5);
  const [clear, mark] = useState(false);
  const [temporary, warn] = useState(false);
  const first = !before && !snapshot;
  const baseline = data?.live
    ? readMatchIds(data.matches) + "\n" + digestClips.map((c) => c.src).join("|")
    : undefined;
  useEffect(() => {
    if (first && baseline)
      try {
        if (!read("digest-v2")) localStorage.setItem("nupix:digest-v2", baseline);
      } catch {
        /* private browsing */
      }
  }, [first, baseline]);
  if (error)
    return (
      <p role="status">
        Team updates unavailable. <button onClick={retry}>Retry updates</button>
      </p>
    );
  if (!data) return null;
  const matches = data.matches;
  const fresh = unreadMatches(matches, known, before);
  const clips = digestClips.filter((c) => !first && !seen.has(c.src));
  const personal = player && personalDigest(matches, player.steamId);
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
  const newIds = new Set(fresh.map((g) => g.id));
  const records = roster.flatMap((p) => {
    const high = latestRecord(p.ratings, newIds);
    return high ? [{ p, high }] : [];
  });
  const updated = matches[0]?.finishedAt;
  return (
    <details className="career digest">
      <summary>
        Team updates ·{" "}
        {clear
          ? temporary
            ? "Read for this visit"
            : "Read"
          : !first
            ? fresh.length +
              (fresh.length === 1 ? " new game · " : " new games · ") +
              clips.length +
              (clips.length === 1 ? " new clip" : " new clips")
            : "Latest activity"}
        {updated && (
          <small>
            Latest game {formatDate(updated)} Oslo · {data.live ? "Feed + archive" : "Saved history only"}
          </small>
        )}
      </summary>
      {player && personal?.latest && (
        <a className="digest-player" href={"#review-" + personal.latest.id + "/stats"}>
          <strong>
            {player.name} · Last {personal.games} {personal.games === 1 ? "game" : "games"}
          </strong>
          <span>
            {personal.scored
              ? personal.wins + (personal.wins === 1 ? " win in " : " wins in ") + personal.scored + " scored"
              : "No scores"}
            {personal.rating != null &&
              " · " + personal.rating.toFixed(2) + " mean Leetify (" + personal.count + ")"}
          </span>
          <span>
            Review latest · {formatMapName(personal.latest.map)} {personal.latest.teamScore?.join("–")} →
          </span>
        </a>
      )}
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
          <div className="digest-groups">
            {records.length > 0 && (
              <section>
                <strong>Personal Leetify records</strong>
                {records.map(({ p, high }) => (
                  <a key={p.steamId} href={"#review-" + high.g.id}>
                    {p.name} · {high.v.toFixed(2)} ↗
                  </a>
                ))}
              </section>
            )}
            {fresh.length > 0 && (
              <section>
                <strong>New matches</strong>
                {fresh.slice(0, limit).map((g) => (
                  <a key={g.id} href={"#review-" + g.id}>
                    {formatMapName(g.map)} · {g.teamScore?.join("–") ?? "Score pending"} ·{" "}
                    {formatDate(g.finishedAt)} ↗
                  </a>
                ))}
              </section>
            )}
            {clips.length > 0 && (
              <section>
                <strong>New clips</strong>
                {clips.slice(0, limit).map((c) => (
                  <a key={c.src} href={c.href}>
                    {c.title} ↗
                  </a>
                ))}
              </section>
            )}
          </div>
          {Math.max(fresh.length, clips.length) > limit && (
            <button onClick={() => more(limit + 10)}>Show more updates</button>
          )}
          {(fresh.length > 0 || clips.length > 0) && baseline && (
            <button
              onClick={() => {
                try {
                  localStorage.setItem("nupix:digest-v2", baseline);
                } catch {
                  warn(true);
                }
                mark(true);
              }}
            >
              Mark all updates as read
            </button>
          )}
        </>
      )}
      {!data.live && <button onClick={retry}>Refresh live updates</button>}
    </details>
  );
}
