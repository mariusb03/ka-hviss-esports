import { useState } from "react";
import { TrophyIcon, SwordIcon, MedalIcon, FlagIcon, CheckIcon } from "@phosphor-icons/react";
import type { Player } from "../../data/players";
import type { TeamHistory } from "../../data/team-history";
import { portrait, mapPhoto } from "../../data/stage";
import { useActivity, mark, seen, useUnread } from "./inbox-state";
import "./inbox.css";

const icons = { Promotions: MedalIcon, Trophies: TrophyIcon, Rivalries: SwordIcon, Challenges: FlagIcon };
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});
export default function Inbox({ data, player }: { data: TeamHistory; player: Player }) {
  const feed = useActivity(data, player)!;
  const { duel, items, partial } = feed;
  const { rival, rounds, wins, losses, label, start, previous } = duel;
  const [filter, choose] = useState("All");
  const [limit, more] = useState(12);
  const [onlyUnread, toggle] = useState(false);
  useUnread(items.filter((i) => i.recent).map((i) => i.readKey));
  const unread = items.filter((i) => i.recent && !seen(i.readKey));
  const filtered = (onlyUnread ? unread : items).filter((i) => filter === "All" || filter === i.kind);
  const pair = player.steamId + "," + rival.steamId;
  const last = rounds.at(-1);
  return (
    <div className="inbox">
      <section
        className="ib-duel"
        aria-label="Weekly rival challenge"
        style={{
          backgroundImage:
            'linear-gradient(90deg,#081920ba,#06131efc 38% 62%,#081920ba),url("' +
            mapPhoto(last?.game.map ?? "de_mirage") +
            '")',
        }}
      >
        <img {...portrait(player)} alt="" />
        <img {...portrait(rival)} alt="" />
        <div>
          <small>Weekly rival · {label}</small>
          <h2>
            {wins === 2
              ? "Victory"
              : losses === 2
                ? "Series lost"
                : wins === 1 && losses === 1
                  ? "Decider"
                  : duel.rematch
                    ? "Revenge match"
                    : "First to two"}
          </h2>
          <div className="ib-score">
            <b>{player.name}</b>
            <strong>
              {wins} – {losses}
            </strong>
            <b>{rival.name}</b>
          </div>
          <p>
            {last
              ? "Last score · " + last.a + "–" + last.b + " " + label
              : previous
                ? "Last duel · " + previous.a + "–" + previous.b + " " + label
                : "Play Premier together to start."}
          </p>
          <div className="ib-actions">
            <a href={"#hub?tab=builder&five=" + pair}>Build duo ↗</a>
            <a href={"#compare/" + player.steamId + "/" + rival.steamId}>Compare ↗</a>
          </div>
        </div>
      </section>
      <details>
        <summary>Challenge rules · resets {new Date(start + 7 * 86400000).toISOString().slice(0, 10)} UTC</summary>
        <p>
          Rivals rotate every Monday at 00:00 UTC. Higher {label} in a shared ranked match wins one round. Ties and
          missing stats don’t count. First to two wins. This challenge awards bragging rights only.
        </p>
        {rounds.map((r, i) => (
          <p key={r.game.key}>
            Game {i + 1} · {r.a}–{r.b} · {date.format(Date.parse(r.game.finishedAt))} Oslo
          </p>
        ))}
      </details>
      {partial && <p role="status">Incomplete history · results are provisional. Unread alerts are paused.</p>}
      <section aria-label="Competitive activity" className="ib-stream">
        <header>
          <div>
            <h2>Activity</h2>
            <p>{unread.length} unread from 30 days · Oslo time</p>
          </div>
          <button disabled={!unread.length} onClick={() => mark(unread.map((i) => i.readKey))}>
            Mark all read
          </button>
        </header>
        <div className="ib-tabs">
          {["All", ...Object.keys(icons)].map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => {
                choose(k);
                more(12);
              }}
            >
              {k}
            </button>
          ))}
          <button aria-pressed={onlyUnread} onClick={() => toggle(!onlyUnread)}>
            Unread only
          </button>
        </div>
        {!filtered.length && (
          <p role="status">
            {onlyUnread ? "You’re caught up for this filter." : "No events in this category yet."}
          </p>
        )}
        {filtered.slice(0, limit).map((item) => {
          const Icon = icons[item.kind],
            fresh = unread.includes(item);
          return (
            <article key={item.key} data-kind={item.kind} data-new={fresh}>
              <a
                href={item.href}
                onClick={() => {
                  if (fresh) mark([item.readKey]);
                }}
              >
                {item.rival ? (
                  <img {...portrait(item.rival)} alt="" />
                ) : (
                  <Icon weight="duotone" size={36} aria-hidden />
                )}
                <div>
                  <small>
                    {item.kind} · {date.format(item.at)}
                  </small>
                  <b>{item.title}</b>
                  <span>{item.detail} ↗</span>
                </div>
              </a>
              {fresh && (
                <button aria-label={"Mark read · " + item.title} onClick={() => mark([item.readKey])}>
                  <CheckIcon size={18} aria-hidden />
                </button>
              )}
            </article>
          );
        })}
        {limit < filtered.length && (
          <button onClick={() => more(limit + 12)}>Show more · {filtered.length - limit}</button>
        )}
      </section>
    </div>
  );
}
