import { useMemo, useRef, useState } from "react";
import competition from "virtual:nupix-replay-competition";
import { portrait, mapPhoto } from "../../data/stage";
import { formatLeetifyRating as rating, formatMapName, formatDate } from "../../data/match-format";
import type { TeamHistory } from "../../data/team-history";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { sessionLink } from "../../data/sessions";
import { ids, row, archiveLink } from "../../data/hub";
import { publishedReview } from "../../replay/published";
import { highlightLibrary } from "../../replay/videos";
import { highlightClipKey, highlightTitle, isReverseClip } from "../../replay/video-format";
import { compareHighlightQuality } from "../../replay/highlight-quality";
import { report, result, record, sessions, locate, summary } from "../../data/session-report";
import "./sessions.css";
import ExportCard from "../../components/ui/ExportCard";

const date = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});
const first = (games: Game[]) => games[0];
const title = (games: Game[]) => date.format(Date.parse(first(games).finishedAt));
const href = (games: Game[]) => sessionLink(first(games).id);
export default function Sessions({ history, match }: { history: TeamHistory; match: string | null }) {
  const lists = useMemo(() => sessions(history.matches), [history]);
  const selected = match ? locate(lists, match) : 0;
  const games = lists[selected];
  if (!games)
    return (
      <p role="status">
        This session isn’t in the available history.{" "}
        {lists.length > 0 && <a href="#hub?tab=sessions">Open latest session ↗</a>}
      </p>
    );
  return (
    <div className="sessions">
      <div className="ss-picker">
        {lists[selected + 1] && <a href={href(lists[selected + 1])}>← Older</a>}
        <select
          aria-label="Choose session"
          value={selected}
          onChange={(e) => (location.hash = href(lists[Number(e.target.value)]))}
        >
          {lists.map((list, i) => (
            <option key={first(list).key} value={i}>
              {formatDate(first(list).finishedAt, "en-GB")} · {list.length} {list.length === 1 ? "game" : "games"}{" "}
              · {record(list)}
            </option>
          ))}
        </select>
        {lists[selected - 1] && <a href={href(lists[selected - 1])}>Newer →</a>}
      </div>
      <Report games={games} key={first(games).key} partial={history.incomplete || !history.live} />
    </div>
  );
}
function Report({ games, partial }: { games: Game[]; partial: boolean }) {
  const r = useMemo(() => report(games, competition), [games]);
  const mvp = r.awards.find((a) => a.title === "Session MVP");
  const star = mvp?.winners[0] ?? r.table[0].player;
  const [id, focus] = useState(star.steamId);
  const player = r.table.find((t) => t.player.steamId === id) ?? r.table[0];
  const [award, reveal] = useState(-1);
  const prize = r.awards[award];
  const [copied, set] = useState("");
  const keySet = new Set(games.flatMap(ids));
  const clips = highlightLibrary.filter((c) => keySet.has(c.matchId)).sort(compareHighlightQuality);
  const best = clips.find((c) => !isReverseClip(c));
  const funny = clips.find((c) => isReverseClip(c));
  const start = first(games),
    end = games.at(-1)!;
  const text = summary(r, title(games), new URL(href(games), location.href).href, partial);
  const timeline = useRef<HTMLElement>(null);
  const peak = Math.max(0.01, ...player.ratings.map(Math.abs));
  const scored = games.filter((g) => result(g) !== "?").length;
  return (
    <>
      <section
        className="ss-cover"
        aria-label="Squad session"
        style={{
          backgroundImage:
            'linear-gradient(90deg,#071824 10%,#081926d6 55%,#08253266),url("' + mapPhoto(end.map) + '")',
        }}
      >
        <strong aria-hidden="true">{star.number}</strong>
        <img {...portrait(star)} alt="" />
        <div>
          <small>
            {title(games)} · {games.length} {games.length === 1 ? "game" : "games"}
          </small>
          <h2>{r.record}</h2>
          <p>
            {scored
              ? (r.margin > 0 ? "+" : "") + r.margin + " rounds across " + scored + " scored"
              : "Score pending"}{" "}
            · {r.table.length} players
          </p>
          <p>
            {games.length === 1 ? "Finished " : "Finishes "}
            {formatDate(start.finishedAt, "en-GB")}
            {games.length > 1 && " → " + formatDate(end.finishedAt, "en-GB")} Oslo
          </p>
          {games.length > 1 && (
            <p>
              {Math.floor(r.span / 60)}h {r.span % 60}m between first and last finishes
            </p>
          )}
          <div className="ss-star">
            <small>{mvp ? (mvp.winners.length > 1 ? "Joint MVPs" : "Session MVP") : "Player spotlight"}</small>
            <b>{mvp ? mvp.winners.map((p) => p.name).join(" + ") : star.name}</b>
            {mvp && (
              <>
                {mvp.detail} · min {r.minimum} rated
              </>
            )}
          </div>
        </div>
      </section>
      <div className="ss-tools">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              set("Copied");
            } catch {
              set("Select and copy the report below");
            }
          }}
        >
          Copy for Discord
        </button>
        {!!r.awards.length && (
          <button aria-expanded={!!prize} onClick={() => reveal(prize ? -1 : 0)}>
            {prize ? "Close ceremony" : "Play awards"}
          </button>
        )}
        <ExportCard
          title={r.record}
          lines={[
            title(games) + (partial ? " · Partial history" : ""),
            r.story,
            ...r.awards.map((a) => a.title + " · " + a.winners.map((p) => p.name).join(" + ") + " · " + a.detail),
          ]}
        />
        <span role="status">{copied}</span>
        <a href="#hub?tab=night">Next match ↗</a>
        <a href={"#hub?tab=room&match=" + encodeURIComponent(end.id)}>Vote on last match ↗</a>
        <details>
          <summary>How it’s scored</summary>
          <p>
            Consecutive finishes up to two hours apart form a session, even across midnight. All modes and lineup
            changes count. MVP uses the highest average Leetify rating across at least {r.minimum} rated{" "}
            {r.minimum === 1 ? "game" : "games"}. Consistency uses the highest minimum rating. Top duos use mean
            rating while starting on the same side. Both need {Math.max(2, r.minimum)} rated games. Other awards
            total recorded stats. Opening deaths and clutches use available replays.
          </p>
        </details>
      </div>
      {copied.startsWith("Select") && (
        <textarea aria-label="Discord summary" readOnly rows={8} value={text} onFocus={(e) => e.target.select()} />
      )}
      {prize && (
        <section className="ss-ceremony" aria-label="Awards ceremony">
          <div key={prize.title} aria-live="polite">
            <img {...portrait(prize.winners[0])} alt="" />
            <div>
              <small>
                {award + 1} / {r.awards.length} · {prize.title}
              </small>
              <h3>{prize.winners.map((p) => p.name).join(" + ")}</h3>
              <b>{prize.detail}</b>
            </div>
          </div>
          <button onClick={() => reveal(award + 1 < r.awards.length ? award + 1 : -1)}>
            {award + 1 < r.awards.length ? "Next award →" : "Finish"}
          </button>
        </section>
      )}
      {partial && <p role="status">Partial history · session boundaries and awards may change.</p>}
      <section ref={timeline} tabIndex={-1} className="ss-run" aria-label="Session timeline">
        <header>
          <div>
            <h3>Match timeline</h3>
            <p className="ss-story">{r.story}</p>
          </div>
          <label>
            Follow{" "}
            <select value={player.player.steamId} onChange={(e) => focus(e.target.value)}>
              {r.table.map((t) => (
                <option key={t.player.steamId} value={t.player.steamId}>
                  {t.player.name}
                </option>
              ))}
            </select>
          </label>
        </header>
        <p>
          Earliest first · {player.player.name} · {rating(player.avg)} average Leetify · {player.ratings.length}/
          {games.length} rated
        </p>
        <div className="ss-rail" key={player.player.steamId}>
          {games.map((game, i) => {
            const link = archiveLink(game, publishedReview);
            const line = row(game, player.player.steamId);
            const value = line?.leetify_rating;
            const rated = value != null && Number.isFinite(value);
            return (
              <a key={game.key} href={link.href} data-outcome={result(game)}>
                <div
                  style={{
                    backgroundImage: 'linear-gradient(#04121a4d,#04121aff),url("' + mapPhoto(game.map) + '")',
                  }}
                >
                  <small>
                    G{String(i + 1).padStart(2, "0")} / {formatDate(game.finishedAt, "en-GB").slice(-5)}
                  </small>
                  <b>{formatMapName(game.map)}</b>
                  <strong>{result(game) === "?" ? "Pending" : game.teamScore!.join(" – ")}</strong>
                </div>
                <span className="ss-plot" aria-hidden="true">
                  {rated && (
                    <i
                      data-negative={value < 0}
                      style={{ height: Math.max(2, (Math.abs(value) / peak) * 50) + "%" }}
                    />
                  )}
                </span>
                <span>{!line ? "Sat out" : rated ? rating(value) + " rating" : "Unrated"}</span>
                <small>{link.label} ↗</small>
              </a>
            );
          })}
        </div>
      </section>
      <div className="ss-grid">
        <section className="ss-board">
          <h3>Squad performance</h3>
          <div>
            <span>Player</span>
            <span>Games</span>
            <span>Kills</span>
            <span>ADR</span>
            <span>Rating</span>
          </div>
          {r.table.map((t) => (
            <button
              key={t.player.steamId}
              aria-pressed={t === player}
              onClick={() => {
                focus(t.player.steamId);
                timeline.current?.focus({ preventScroll: true });
                timeline.current?.scrollIntoView({ block: "nearest" });
              }}
            >
              <span>
                <img {...portrait(t.player)} alt="" />
                {t.player.name}
              </span>
              <span>{t.played.length}</span>
              <span>{t.kills ?? "—"}</span>
              <span>{t.adr?.toFixed(1) ?? "—"}</span>
              <span>{rating(t.avg)}</span>
            </button>
          ))}
          <p>Select a player to update the timeline. ADR and rating are match averages.</p>
        </section>
        <section className="ss-awards">
          <h3>Session awards</h3>
          {r.awards.length === 0 && <p>Waiting for player stats.</p>}
          {r.awards.map((a) => (
            <div key={a.title}>
              <img alt="" {...portrait(a.winners[0])} />
              <div>
                <small>{a.title}</small>
                <b>{a.winners.map((p) => p.name).join(" + ")}</b>
              </div>
              <span>{a.detail}</span>
            </div>
          ))}
          {r.duos.map((d) => (
            <a key={d.a.steamId + d.b.steamId} href={"#compare/" + d.a.steamId + "/" + d.b.steamId}>
              <div>
                <small>Top duo · {d.n} games</small>
                <b>
                  {d.a.name} + {d.b.name} ↗
                </b>
              </div>
              <span>{rating(d.avg)} avg</span>
            </a>
          ))}
          <p>
            {games.filter((g) => ids(g).some((k) => competition[k])).length}/{games.length} games with replay stats
          </p>
        </section>
      </div>
      {(best || funny) && (
        <section className="ss-film" aria-label="Session moments">
          {[best, funny].map(
            (c, i) =>
              c && (
                <a
                  key={c.src}
                  href={"#highlights/" + c.matchId + "/" + highlightClipKey(c)}
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg,#041420fa,#04142060),url("' + (c.posterSrc ?? mapPhoto(c.map)) + '")',
                  }}
                >
                  <small>{i ? "Bloopers · Reverse highlight" : "Play of the session"}</small>
                  <h3>{c.player}</h3>
                  {highlightTitle(c)} · Round {c.round} ▶
                </a>
              ),
          )}
        </section>
      )}
    </>
  );
}
