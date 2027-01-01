import { useMemo, useState } from "react";
import competition from "virtual:nupix-replay-competition";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { formatDate, formatMapName, formatLeetifyRating } from "../../data/match-format";
import { sessionLink } from "../../data/sessions";
import { mapPhoto, portrait } from "../../data/stage";
import { row } from "../../data/hub";
import { sessions, report, result } from "../../data/session-report";
import type { lineup } from "./model";
import "./night.css";
export function Night({
  games,
  draft,
  refresh,
  locked,
}: {
  games: Game[];
  draft: ReturnType<typeof lineup>;
  refresh: () => void;
  locked: boolean;
}) {
  const [updated, mark] = useState<Game[]>();
  const latest = useMemo(() => {
    const list = sessions(games)[0];
    return list && report(list, competition);
  }, [games]);
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const team = draft.slots.map((p) => p.id);
  const choice = params.get("map");
  const selected =
    locked && team.join(",") === params.get("five") && games.some((g) => g.map === choice) ? choice : null;
  const last = latest?.games.at(-1);
  const pick = draft.maps.find((m) => m.list.length >= 3 && m.map !== last?.map);
  const map = selected || (locked && pick?.map);
  const mvp = latest?.awards.find((a) => a.title === "Session MVP");
  const leaders = latest?.table.filter((t) => t.avg != null && t.ratings.length >= latest.minimum);
  const closest = leaders?.[1];
  const difference = closest && Math.round(1000 * (leaders![0].avg! - closest.avg!)) / 10;
  let streak = 0;
  if (latest)
    for (const game of [...latest.games].reverse()) {
      if (result(game) !== "W") break;
      streak++;
    }
  return (
    <section
      className="night-desk"
      aria-label="Match night briefing"
      style={{
        backgroundImage: 'linear-gradient(100deg,#051926 20%,#061925ce),url("' + mapPhoto(map || last?.map) + '")',
      }}
    >
      <div>
        <small>01 / Latest squad session {last && " · " + formatDate(last.finishedAt, "en-GB") + " Oslo"}</small>
        {latest && last ? (
          <>
            <h2>
              {latest.record}
              {streak >= 2 && " · " + streak + " straight wins"}
            </h2>
            <p>{latest.story}</p>
            {mvp && (
              <div className="night-lead">
                <img {...portrait(mvp.winners[0])} alt="" />
                <div>
                  <b>
                    {mvp.winners.map((p) => p.name).join(" + ")} · {mvp.detail}
                  </b>
                  <p>
                    {closest && difference
                      ? closest.player.name + " trails by " + difference + " rating points"
                      : "MVP · minimum " + latest.minimum + " rated"}
                  </p>
                </div>
              </div>
            )}
            {locked && (
              <p>
                {team.filter((id) => row(last, id)).length}/5 starters appeared in the last game · results include
                all lineups
              </p>
            )}
            <a href={sessionLink(last.id)}>Scoreboard & awards ↗</a>
          </>
        ) : (
          <p>Waiting for a recorded match.</p>
        )}
        <button
          disabled={updated === games}
          onClick={() => {
            mark(games);
            refresh();
          }}
        >
          Refresh results
        </button>
        {updated && <small aria-live="polite">{updated === games ? "Checking…" : "History reloaded"}</small>}
      </div>
      <div>
        <small>02 / {selected ? "Veto winner" : map ? "Next map idea" : "Game plan"}</small>
        <h2>{map ? formatMapName(map) : locked ? "Ready to veto" : "Build your five"}</h2>
        {map ? (
          <>
            <p>
              {selected
                ? "Review the opening routes before queuing."
                : "Highest weighted alternative with at least three games together. " +
                  pick?.list.length +
                  " games on record."}
            </p>
            <a href={"#hub?tab=maps&map=" + encodeURIComponent(map) + "&five=" + team.join(",")}>Scout map ↗</a>
          </>
        ) : (
          <p>
            {locked
              ? "No alternative has three games together yet. Use veto to choose."
              : "Select five players below and lock your lineup."}
          </p>
        )}
        {locked && !selected && (
          <a className="draft-cta" href={"#map-prep?five=" + team.join(",")}>
            Start veto ↗
          </a>
        )}
        <p>
          Challenge · {streak ? "Keep the win streak going" : "Win the next two games"} · {Math.min(2, streak)}/2
          consecutive wins in the latest session
        </p>
        <a href="#hub?tab=inbox">Weekly rivalry ↗</a>
        {locked && (
          <p>
            Roles and rating · up to 20 scored games per player
            {draft.entry &&
              " · " + draft.entry.player.name + " " + formatLeetifyRating(draft.entry.base) + " on entry"}
          </p>
        )}
      </div>
    </section>
  );
}
