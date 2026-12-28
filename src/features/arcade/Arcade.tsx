import { SquadGoals } from "./SquadGoals";
import { useEffect, useState } from "react";
import {
  CrosshairIcon,
  LightningIcon,
  SkullIcon,
  CrownIcon,
  ShieldIcon,
  SunIcon,
  StarIcon,
  EyeIcon,
  DiamondIcon,
  TrophyIcon,
  LockSimpleIcon,
} from "@phosphor-icons/react";
import type { Player } from "../../data/players";
import { mapLabel } from "../../data/match-format";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { portrait, mapPhoto } from "../../data/stage";
import { collection, display } from "./results";
import "./arcade.css";

const icons = [
  SkullIcon,
  LightningIcon,
  CrosshairIcon,
  CrownIcon,
  ShieldIcon,
  SunIcon,
  StarIcon,
  EyeIcon,
  DiamondIcon,
  TrophyIcon,
];
const colors = [
  "#ff9e86",
  "#fada76",
  "#93ece3",
  "#ffacdc",
  "#9ecaff",
  "#ffbd68",
  "#f5d678",
  "#72e6a7",
  "#ecafff",
  "#fbd483",
];
function Medal({ index }: { index: number }) {
  const Icon = icons[index];
  return (
    <span className="arc-medal" aria-hidden="true" style={{ color: colors[index] }}>
      <Icon weight="fill" />
    </span>
  );
}
const date = (n: number | string) => new Date(n).toISOString().slice(0, 10);

export default function Arcade({ player, games }: { player: Player; games: Game[] }) {
  const { records, badges } = collection(games, player.steamId);
  const memory = "nupix:earned:" + player.steamId;
  const [known] = useState<string[] | null>(() => {
    try {
      const list = JSON.parse(localStorage.getItem(memory) ?? "null");
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  });
  const unlocked = JSON.stringify(badges.filter((b) => b.earned).map((b) => b.label));
  useEffect(() => {
    if (games.length)
      try {
        localStorage.setItem(memory, unlocked);
      } catch {
        /* optional */
      }
  }, [memory, unlocked, games.length]);
  const key = "nupix:pin:" + player.steamId;
  const [pin, setPin] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [temporary, warn] = useState(false);
  const equipped = badges.findIndex((b) => b.earned && b.label === pin);
  const [index, select] = useState(() =>
    equipped >= 0
      ? equipped
      : Math.max(
          0,
          badges.findIndex((b) => b.earned),
        ),
  );
  const badge = badges[index];
  const next = badges
    .filter((b) => !b.earned && b.available)
    .sort((a, b) => b.value / b.target - a.value / a.target)[0];
  const earned = badges.filter((b) => b.earned).length;
  return (
    <div className="arc">
      <section
        className="arc-banner"
        style={{
          backgroundImage:
            "linear-gradient(90deg,#081b22 30%,#08202a99),url(" +
            mapPhoto(records[0].best?.game.map || "de_nuke") +
            ")",
        }}
      >
        <img {...portrait(player)} alt="" />
        <div>
          <small>
            Career collection · {earned} / {badges.length}
          </small>
          <h2>{player.name}</h2>
          <b>{equipped >= 0 ? pin : "Pick a badge to wear"}</b>
        </div>
        {equipped >= 0 && <Medal index={equipped} key={pin} />}
      </section>
      <div className="arc-vault">
        <section>
          <h2>Badge locker</h2>
          {next && (
            <button
              onClick={() => {
                select(badges.indexOf(next));
                requestAnimationFrame(() =>
                  document.querySelector(".arc-detail")?.scrollIntoView({ block: "nearest" }),
                );
              }}
            >
              Next up · {next.label} · {display(next.value, next.target)} / {next.target}
            </button>
          )}
          <div className="arc-grid">
            {badges.map((b, i) => (
              <button
                key={b.label}
                aria-pressed={i === index}
                data-new={b.earned && known !== null && !known.includes(b.label)}
                data-earned={b.earned}
                onClick={() => {
                  select(i);
                  if (matchMedia("(max-width:940px)").matches)
                    requestAnimationFrame(() =>
                      document
                        .querySelector(".arc-detail")
                        ?.scrollIntoView({ block: "nearest", behavior: "instant" }),
                    );
                }}
                aria-label={b.label + (b.earned ? " · earned" : " · locked")}
              >
                <Medal index={i} />
                {!b.earned && <LockSimpleIcon weight="fill" aria-hidden="true" />}
                <span>{b.label}</span>
              </button>
            ))}
          </div>
        </section>
        <article className="arc-detail" key={index} aria-live="polite">
          <Medal index={index} />
          <small>
            {badge.rarity} · {badge.earned ? "Unlocked" : badge.available ? "Locked" : "No data"}
          </small>
          <h3>{badge.label}</h3>
          <span>
            {badge.goal} · {badge.available ? display(badge.value, badge.target) : "—"} / {badge.target}
          </span>
          {badge.unlock && (
            <a href={"#review-" + badge.unlock.id}>First earned · {date(badge.unlock.finishedAt)} ↗</a>
          )}
          {badge.earned && (
            <button
              onClick={() => {
                const next = equipped === index ? null : badge.label;
                setPin(next);
                if (next) document.dispatchEvent(new Event("nupix-unlock"));
                try {
                  if (next) localStorage.setItem(key, next);
                  else localStorage.removeItem(key);
                  warn(false);
                } catch {
                  warn(true);
                }
              }}
            >
              {equipped === index ? "Unequip" : "Equip badge"}
            </button>
          )}
          {badge.earned && <small>{temporary ? "Session only" : "Saved on this device"}</small>}
        </article>
      </div>
      <SquadGoals games={games} />
      <section className="arc-records">
        <h2>Personal records</h2>
        <small>All modes · first match to reach each best</small>
        <div>
          {records.map(({ best, label, count, target }) => (
            <article key={label}>
              <small>{label}</small>
              <strong>{best ? display(best.value, target) : "—"}</strong>
              {best ? (
                <a href={"#review-" + best.game.id + "/stats?player=" + player.steamId}>
                  {mapLabel(best.game.map || "Match")} · {date(best.game.finishedAt)} ↗
                </a>
              ) : (
                <span>No data</span>
              )}
              <small>{count} measured</small>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
