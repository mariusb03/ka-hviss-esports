import HistoryNotice from "./HistoryNotice";
import { Career } from "./Career";
import PlayerForm from "./PlayerForm";
import competition from "virtual:nupix-replay-competition";
import { lookupReplayRow } from "../data/extra-match-stats";
import { useEffect, useState } from "react";
import {
  TrophyIcon,
  StarIcon,
  LightningIcon,
  FireIcon,
  ShieldIcon,
  EyeIcon,
  CrownIcon,
  HeartIcon,
  MedalIcon,
  GhostIcon,
  DiamondIcon,
} from "@phosphor-icons/react";
const symbols: Record<string, typeof TrophyIcon> = {
  "On fire": FireIcon,
  Untouched: ShieldIcon,
  "One point short": HeartIcon,
  "First star": StarIcon,
  "Sharp eye": EyeIcon,
  "Full house": CrownIcon,
  "Season sweep": MedalIcon,
  "Twenty club": DiamondIcon,
  Ghost: GhostIcon,
  "Last alive": LightningIcon,
};
function Crest({ label }: { label: string }) {
  const SymbolIcon = symbols[label] ?? TrophyIcon;
  return (
    <div className="crest" aria-hidden="true">
      <svg viewBox="0 0 80 86">
        <path
          d="M40 3 75 16 71 55 40 81 9 55 5 16Z"
          stroke="currentColor"
          strokeWidth="3"
          fill="currentColor"
          fillOpacity=".12"
        />
        <path d="M15 22 40 12 65 22M21 53 40 69 59 53" stroke="currentColor" strokeWidth="3" fill="none" />
      </svg>
      <SymbolIcon weight="fill" size={29} />
    </div>
  );
}
import type { PlayerReport } from "../../server/application/playerService";
import type { TeamHistory } from "../data/team-history";
import type { useResource } from "../data/use-resource";
import { players } from "../data/players";
import { highlightLibrary } from "../replay/videos";
import { mapLabel } from "../data/match-format";
import { honors, streak } from "../data/honors";
import "./Squad.css";
function Unlock({ id, earned }: { id: string; earned: string }) {
  const [notice, set] = useState("");
  useEffect(() => {
    const key = "nupix:trophies:" + id;
    try {
      const old = localStorage.getItem(key),
        saved = new Set(old?.split("|") ?? []);
      const fresh = earned.split("|").filter((v) => v && !saved.has(v));
      if (!fresh.length) return;
      localStorage.setItem(key, [...saved, ...fresh].join("|"));
      if (!old) return;
      localStorage.setItem("nupix:latestAward", fresh.join(" · "));
      const show = setTimeout(() => {
        set("Unlocked · " + fresh.join(" · "));
        document.dispatchEvent(new Event("nupix-unlock"));
      }, 100);
      const hide = setTimeout(() => set(""), 6000);
      return () => {
        clearTimeout(show);
        clearTimeout(hide);
      };
    } catch {
      /* storage optional */
    }
  }, [earned, id]);
  return notice ? (
    <aside role="status" className="unlock">
      {notice}
    </aside>
  ) : null;
}
export default function Cabinet({
  id,
  data,
  resource,
}: {
  id: string;
  data: PlayerReport;
  resource: ReturnType<typeof useResource<TeamHistory>>;
}) {
  const { data: history, error, retry } = resource;
  const name = players.find((p) => p.steamId === id)?.name;
  const clips = highlightLibrary.filter((c) => c.player.toLowerCase() === name?.toLowerCase());
  const skills = Object.entries(data.profile.rating).filter(
    (r): r is [string, number] => typeof r[1] === "number",
  );
  const maps = data.mapPerformance.rows
    .filter((m) => m.games >= 3)
    .sort((a, b) => b.wins / b.games - a.wins / a.games);
  const matches = (history?.matches ?? []).filter((m) => m.stats.some((r) => r.steam64_id === id));
  const scored = matches.filter((m) =>
    m.stats.every((r) => r.initial_team_number > 0 && r.initial_team_number === m.stats[0].initial_team_number),
  );
  const mate = players
    .filter((p) => p.steamId !== id)
    .map((p) => ({
      p,
      wins: scored.filter(
        (m) => m.teamScore && m.teamScore[0] > m.teamScore[1] && m.stats.some((r) => r.steam64_id === p.steamId),
      ).length,
    }))
    .sort((a, b) => b.wins - a.wins)[0];
  const best = streak(
    matches.map((m) => (scored.includes(m) && m.teamScore && m.teamScore[0] > m.teamScore[1] ? "Win" : "Other")),
  );
  const evidence = matches.flatMap((m) => {
    const row = m.stats.find((r) => r.steam64_id === id)!;
    const stats = lookupReplayRow(row, [m.id, ...(m.previousIds ?? [])].map((k) => competition[k]).find(Boolean));
    return stats ? [stats] : [];
  });
  const flawless = evidence.reduce((sum, r) => sum + (r.flawlessAces ?? 0), 0),
    close = evidence.reduce((sum, r) => sum + (r.oneHpLosses ?? 0), 0);
  const kast = evidence.flatMap((p) => (p.kast ? [p.kast] : []));
  const rounds = kast.reduce((sum, k) => sum + k.rounds, 0);
  const medals = [
    {
      label: "Untouched",
      rarity: "Mythic",
      goal: "Surviving ace with every HP sample at 100",
      value: flawless,
      target: 1,
      earned: flawless > 0,
    },
    {
      label: "One point short",
      rarity: "Rare",
      goal: "Lost final duel to a player last sampled at 1 HP",
      value: close,
      target: 1,
      earned: close > 0,
    },
    ...honors(matches, id, clips, data.peakRating),
    {
      label: "On fire",
      rarity: "Epic",
      goal: "Consecutive Nupix wins",
      value: best,
      target: 10,
      earned: best >= 10,
    },
  ];
  const ranked = medals.map((m) => ({
    ...m,
    available:
      m.label === "Twenty club"
        ? data.peakRating != null
        : ["Untouched", "One point short"].includes(m.label)
          ? evidence.some((e) => e.sampledHealth)
          : m.label === "On fire"
            ? scored.some((g) => g.teamScore)
            : ["First star", "Sharp eye", "Season sweep", "Full house"].includes(m.label)
              ? matches.some((g) =>
                  g.stats.some(
                    (r) =>
                      r.steam64_id === id &&
                      r[
                        m.label === "First star" ? "mvps" : m.label === "Sharp eye" ? "total_hs_kills" : "multi5k"
                      ] != null,
                  ),
                )
              : true,
  }));
  const earned = ranked.filter((m) => m.earned);
  const [filter, setFilter] = useState("All");
  const pending = ranked
    .filter((m) => m.available && !m.earned)
    .sort((a, b) => b.value / b.target - a.value / a.target);
  const next = pending[0];
  const categories = [
    ["All", ranked],
    ["Earned", earned],
    ["In progress", pending],
    ["No data", ranked.filter((m) => !m.available && !m.earned)],
  ] as const;
  const visible = categories.find(([name]) => name === filter)?.[1] ?? ranked;
  return (
    <section className="player-report-section">
      {history && <HistoryNotice coverage={history.coverage} retry={retry} />}
      {history && (
        <a className="back-link" href={"#hub?tab=arcade&film=" + id}>
          Badge locker & personal records →
        </a>
      )}
      {history && <Career games={matches} id={id} earned={earned.map((m) => m.label)} />}
      {history && <PlayerForm key={id} matches={matches} id={id} />}
      <details className="insight-fold">
        <summary>Career stats & partnerships</summary>
        <div className="insights">
          {rounds > 0 ? (
            <p>
              <b>KAST · {((100 * kast.reduce((sum, k) => sum + k.credited, 0)) / rounds).toFixed(1)}%</b>
              <br />
              {rounds} rounds · {kast.length} complete demos
            </p>
          ) : (
            <p>KAST needs a complete demo.</p>
          )}
          {skills.length === 3 && (
            <svg viewBox="0 0 240 165" role="img" aria-label={skills.map(([k, v]) => k + " " + v).join(", ")}>
              {[1, 0.66, 0.33].map((n) => (
                <polygon
                  key={n}
                  points="120,28 35,125 205,125"
                  transform={"translate(120 93) scale(" + n + ") translate(-120 -93)"}
                  stroke="var(--line)"
                  fill="none"
                />
              ))}
              <polygon
                fill="#9ae3f155"
                stroke="var(--accent)"
                points={skills
                  .map(([, v], i) =>
                    [120 + ([0, -85, 85][i] * v) / 100, 93 + ([-65, 32, 32][i] * v) / 100].join(","),
                  )
                  .join(" ")}
              />
              {skills.map(([k, v], i) => (
                <text
                  key={k}
                  x={[120, 54, 187][i]}
                  y={i === 0 ? 18 : 148}
                  fontSize="12"
                  textAnchor="middle"
                  fill="currentColor"
                >
                  {k} {Math.round(v)}
                </text>
              ))}
            </svg>
          )}
          <div>
            {maps.length > 1 && (
              <p>
                Premier win rate · 3+ games per map
                <br />
                {[maps[0], maps[maps.length - 1]].map((m) => (
                  <b key={m.name}>
                    {mapLabel(m.name)} {Math.round((m.wins / m.games) * 100)}%{" "}
                  </b>
                ))}
              </p>
            )}
            {history && (
              <p>
                {matches.length} archived appearances · {best} straight wins at best
              </p>
            )}
            {mate?.wins > 0 && (
              <a href={"#compare/" + id + "/" + mate.p.steamId}>
                Most shared wins · {mate.p.name} ({mate.wins})
              </a>
            )}
          </div>
        </div>
      </details>
      {error ? (
        <button className="surface-button" onClick={retry}>
          Retry trophy history
        </button>
      ) : !history ? (
        <p role="status">Checking team history…</p>
      ) : (
        <>
          <Unlock id={id} earned={earned.map((m) => m.label).join("|")} />
          <details className="trophy-fold" id="trophies">
            <summary>
              Trophy cabinet · {earned.length}/{medals.length} earned
            </summary>
            <p className="nupix-muted">
              {earned.length} of {medals.length} · Archive, published clips and recent rating history. Missing
              records don’t count.
            </p>
            <div className="pills">
              {categories.map(([name, list]) => (
                <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>
                  {name} ({list.length})
                </button>
              ))}
            </div>
            {!visible.length && <p>No achievements in this group.</p>}
            <div className="medals">
              {visible.map((m) => (
                <div key={m.label} data-earned={m.earned} data-tier={m.rarity}>
                  <Crest label={m.label} />
                  <small>
                    {" "}
                    {m.rarity} · {m.earned ? "Earned" : m.available ? "In progress" : "No data"}
                  </small>
                  <b>{m.label}</b>
                  {m.available && (
                    <progress value={Math.min(m.value, m.target)} max={m.target} aria-label={m.goal} />
                  )}
                  <span>
                    {m.goal} · {m.available ? m.value.toLocaleString() : "—"} / {m.target.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </details>
          {next && (
            <p className="next-medal">
              Closest goal · <b>{next.label}</b> — {next.goal} · {next.value}/{next.target}
            </p>
          )}
        </>
      )}
    </section>
  );
}
