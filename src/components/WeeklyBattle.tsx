import { useState, type RefObject } from "react";
import { players } from "../data/players";
import { weekStart } from "../data/hub";
import { mapLabel } from "../data/match-format";
import { highlightTitle } from "../replay/video-format";
import { rememberVolume, restoreVolume } from "../replay/volume";
import { candidateId, shortlist, validVotes } from "../replay/weekly-battle";
import type { highlightLibrary } from "../replay/videos";
import "./WeeklyBattle.css";

const members = players.map((p) => p.steamId);
type Props = { clips: typeof highlightLibrary; editor: RefObject<HTMLVideoElement | null> };

export default function WeeklyBattle({ clips: candidates, editor }: Props) {
  const [open, setOpen] = useState(() => new URLSearchParams(location.hash.split("?")[1]).get("battle") === "1");
  const week = weekStart(new Date(candidates[0].finishedAt));
  const storage = "nupix:ballot:" + week;
  const eligible = candidates.map(candidateId);
  const [votes, setVotes] = useState<Record<string, string>>(() => {
    try {
      return validVotes(JSON.parse(localStorage.getItem(storage) ?? "{}"), members, eligible);
    } catch {
      return {};
    }
  });
  const [voter, choose] = useState("");
  const clips = shortlist(candidates, votes);
  const ids = clips.map(candidateId);
  const [selection, select] = useState("");
  const index = Math.max(0, ids.indexOf(selection));
  const [code, edit] = useState("");
  const [message, note] = useState("");
  const [failed, setFailed] = useState(false);
  const active = clips[index];
  const counts = ids.map((id) => Object.values(votes).filter((v) => v === id).length);
  const total = Object.keys(votes).length;
  function pick(i: number) {
    if (index !== i) {
      select(ids[i]);
      setFailed(false);
      note("");
    }
  }
  function record(token: string) {
    const [id, ref, ...extra] = token.trim().split("|");
    if (extra.length || !members.includes(id) || !eligible.includes(ref)) {
      note("Invalid code. Use a roster member and a published highlight from the shortlist’s UTC week.");
      return;
    }
    const next = { ...votes, [id]: ref };
    let saved = false;
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      saved = true;
    } catch {
      /* session only */
    }
    setVotes(next);
    select(ref);
    setFailed(false);
    note((votes[id] ? "Vote updated" : "Vote counted") + (saved ? " on this device." : " for this session only."));
  }
  return (
    <details className="hub-card weekly-battle" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Weekly battle · {week.slice(0, 10)} UTC · {total}/{players.length} voted
      </summary>
      {open && (
        <>
          <p>
            Watch the top {Math.min(5, clips.length)} from the latest recorded week. Imported votes can nominate
            other highlights from the same week. Each member gets one pick and can change it.
          </p>
          <div className="battle-grid">
            <div>
              {failed ? (
                <p role="alert">
                  Video unavailable. Try another entry or <a href={"#highlights/" + ids[index]}>open the clip</a>.
                </p>
              ) : (
                <video
                  key={active.src}
                  controls
                  playsInline
                  preload="metadata"
                  src={active.src}
                  poster={active.posterSrc}
                  aria-label={"Contender " + (index + 1) + " · " + active.player}
                  ref={restoreVolume}
                  onVolumeChange={(e) => rememberVolume(e.currentTarget)}
                  onPlay={() => editor.current?.pause()}
                  onError={() => setFailed(true)}
                />
              )}
              <div className="hub-line">
                <strong>
                  {active.player} · {highlightTitle(active)}
                </strong>
                <a href={"#highlights/" + ids[index]}>View clip →</a>
              </div>
            </div>
            <div className="battle-list" role="group" aria-label="Contenders">
              {clips.map((c, i) => (
                <button
                  type="button"
                  key={ids[i]}
                  aria-pressed={i === index}
                  onClick={(event) => {
                    pick(i);
                    if (event.detail && window.matchMedia("(max-width: 760px)").matches) {
                      const panel = event.currentTarget.closest(".weekly-battle");
                      requestAnimationFrame(() =>
                        panel?.querySelector("video")?.scrollIntoView({ block: "nearest" }),
                      );
                    }
                  }}
                >
                  <span>
                    {c.player} · {highlightTitle(c)}
                    <br />
                    <span>
                      {mapLabel(c.map)} · R{c.round}
                    </span>
                  </span>
                  <strong>
                    {counts[i]} {counts[i] === 1 ? "vote" : "votes"}
                  </strong>
                  <progress max={total || 1} value={counts[i]} aria-label={c.player + " vote share"} />
                </button>
              ))}
            </div>
          </div>
          <div className="hub-line">
            <select
              aria-label="Battle voter"
              value={voter}
              onChange={(e) => {
                choose(e.target.value);
                edit("");
                note("");
              }}
            >
              <option value="">Choose your name</option>
              {players.map((p) => (
                <option key={p.steamId} value={p.steamId}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!voter}
              aria-pressed={votes[voter] === ids[index]}
              onClick={() => {
                const token = voter + "|" + ids[index];
                record(token);
                edit(token);
              }}
            >
              Vote for {active.player} · R{active.round}
            </button>
          </div>
          <p>
            Only this device’s votes count here. Send your code to one host to tally together. Names are
            unverified. Highlight link ballots are separate.
          </p>
          <div className="hub-line">
            <input
              aria-label="Vote code"
              placeholder="Paste a vote code"
              maxLength={120}
              value={code}
              onChange={(e) => {
                edit(e.target.value);
                note("");
              }}
              onFocus={(e) => e.target.select()}
            />
            <button
              disabled={!code}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  note("Code copied.");
                } catch {
                  note("Select and copy the code from the field.");
                }
              }}
            >
              Copy
            </button>
            <button disabled={!code} onClick={() => record(code)}>
              Import vote
            </button>
          </div>
          <p role="status">{message}</p>
        </>
      )}
    </details>
  );
}
