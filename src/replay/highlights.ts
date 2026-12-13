import type { Duel, Round } from "./review";
import type { RecordingRoundEvidence } from "./highlight-evidence.ts";
import { compareHighlightQuality } from "./highlight-quality.ts";
import type { ClipKind, HighlightContext, HighlightKind, WhiffStats } from "./video-format.ts";

export type Highlight = {
  round: number;
  name: string;
  attackerId: string;
  side: Duel["attacker"]["side"];
  kills: number;
  startMs: number;
  endMs: number;
  momentMs: number;
  weapons: string[];
};

function highlight(round: number, kills: Duel[]): Highlight {
  const first = kills[0];
  const last = kills[kills.length - 1];
  return {
    round,
    name: first.attacker.name,
    attackerId: first.attacker.id,
    side: first.attacker.side,
    kills: kills.length,
    startMs: Math.max(0, Math.floor(first.seconds * 1000) - 3500),
    endMs: Math.ceil(last.seconds * 1000) + 2800,
    momentMs: Math.round(first.seconds * 1000),
    weapons: [...new Set(kills.map((duel) => duel.weapon).filter(Boolean))],
  };
}

function collectHighlights(rounds: Round[]) {
  const multikills: Highlight[] = [];
  const openers: Highlight[] = [];
  for (const round of rounds) {
    const duels = round.duels;
    if (duels[0]) openers.push(highlight(round.number, [duels[0]]));
    const streaks = new Map<string, Duel[]>();
    for (const duel of duels) {
      const previous = streaks.get(duel.attacker.id) ?? [];
      const last = previous.at(-1);
      if (last && duel.seconds - last.seconds <= 12 && duel.seconds - previous[0].seconds <= 24) {
        previous.push(duel);
      } else {
        if (previous.length >= 2) multikills.push(highlight(round.number, previous));
        streaks.set(duel.attacker.id, [duel]);
      }
    }
    for (const streak of streaks.values()) {
      if (streak.length >= 2) multikills.push(highlight(round.number, streak));
    }
  }
  return { multikills, openers };
}

export function findHighlights(rounds: Round[]) {
  const { multikills, openers } = collectHighlights(rounds);
  return multikills.length
    ? multikills.sort((a, b) => b.kills - a.kills || a.round - b.round || a.momentMs - b.momentMs).slice(0, 8)
    : openers.slice(0, 6);
}

type Segment = { startMs: number; endMs: number };
type RecordingHighlight = Highlight & {
  kind: ClipKind;
  segments: Segment[];
  clutch?: number;
  affected?: number;
  whiff?: WhiffStats;
  context?: HighlightContext;
  singleShot?: boolean;
};

export function enemiesAndTeammates(
  seconds: number,
  side: Duel["attacker"]["side"],
  evidence?: RecordingRoundEvidence,
) {
  if (!evidence?.openingAlive) return;
  const other = side === "T" ? "CT" : "T";
  const remaining = { ...evidence.openingAlive };
  for (const kill of evidence.eliminations ?? []) {
    if (kill.seconds >= seconds) break;
    remaining[kill.side]--;
  }
  return { opponents: Math.max(0, remaining[other]), teammates: Math.max(0, remaining[side]) };
}

function cutAroundEvents(moments: number[], endSeconds?: number) {
  const segments: Segment[] = [];
  for (const seconds of [...new Set(moments)].sort((a, b) => a - b)) {
    const startMs = Math.max(0, Math.floor(seconds * 1000) - 3500);
    const endMs = Math.ceil(seconds * 1000) + 2800;
    const last = segments.at(-1);
    if (last && startMs - last.endMs <= 3500) last.endMs = endMs;
    else segments.push({ startMs, endMs });
  }
  if (endSeconds !== undefined) {
    const last = segments[segments.length - 1];
    last.endMs = Math.min(last.endMs, Math.ceil(endSeconds * 1000) + 1800);
  }
  return segments;
}

function recordingHighlight(
  round: Round,
  kills: Duel[],
  kind: HighlightKind,
  evidence?: RecordingRoundEvidence,
  clutch?: NonNullable<RecordingRoundEvidence["clutch"]>,
): RecordingHighlight & { kind: HighlightKind } {
  const summary = highlight(round.number, kills);
  const moments = kills.map((duel) => duel.seconds);
  if (clutch) moments.push(clutch.from, clutch.to);
  const segments = cutAroundEvents(moments, evidence?.endSeconds);
  const first = kills[0].seconds;
  const balance = enemiesAndTeammates(first, summary.side, evidence);
  const plant = round.motion?.bomb?.ms;
  const context = balance && {
    ...balance,
    paceMs: Math.round((kills.at(-1)!.seconds - first) * 1000),
    trades: kills.filter((duel) => duel.delay !== undefined).length,
    opening: kills.includes(round.duels[0]) || undefined,
    afterPlant: (plant !== undefined && plant <= first * 1000) || undefined,
  };
  return {
    ...summary,
    kind,
    segments,
    clutch: clutch?.opponents,
    context,
    singleShot: kind === "one-tap" || undefined,
  };
}

function smokeCoversDefuse(round: Round, from: number, end: number) {
  const at = round.motion?.bomb?.at;
  return (
    at &&
    round.motion?.utility?.some(
      (effect) =>
        effect.kind === "smoke" &&
        effect.ms <= from * 1000 + 250 &&
        (effect.end ?? effect.ms + 18000) >= end * 1000 - 250 &&
        Math.hypot(effect.at[0] - at[0], effect.at[1] - at[1]) < 135 &&
        Math.abs(effect.at[2] - at[2]) < 80,
    )
  );
}

function enemiesNearBomb(round: Round, from: number, end: number) {
  const motion = round.motion;
  if (!motion?.bomb) return false;
  const [bombX, bombY, bombZ] = motion.bomb.at;
  return motion.frames.some(
    ([ms, ...positions]) =>
      ms >= from * 1000 &&
      ms <= end * 1000 &&
      positions.some(
        ([id, x, y, z]) =>
          motion.players[id]?.side === "T" &&
          Math.hypot(x - bombX, y - bombY) <= 850 &&
          Math.abs(z - bombZ) <= 128,
      ),
  );
}

export function findRecordingHighlights(
  rounds: Round[],
  roster: ReadonlySet<string>,
  evidenceByRound?: ReadonlyMap<number, RecordingRoundEvidence>,
) {
  const clips: (RecordingHighlight & { kind: HighlightKind })[] = [];
  for (const round of rounds) {
    const players = new Map<string, Duel[]>();
    for (const duel of round.duels) {
      if (!roster.has(duel.attacker.id)) continue;
      const kills = players.get(duel.attacker.id) ?? [];
      kills.push(duel);
      players.set(duel.attacker.id, kills);
    }
    const evidence = evidenceByRound?.get(round.number);
    for (const play of evidence?.tactical ?? []) {
      if (!roster.has(play.player.id)) continue;
      const last = play.moments.at(-1)!;
      if (
        play.kind === "ninja-defuse" &&
        !(smokeCoversDefuse(round, play.from, last) || (play.alone && enemiesNearBomb(round, play.from, last)))
      )
        continue;
      const segments = cutAroundEvents([play.from, ...play.moments], evidence?.endSeconds);
      clips.push({
        round: round.number,
        name: play.player.name,
        attackerId: play.player.id,
        side: play.player.side,
        kills: 0,
        weapons: [],
        momentMs: Math.round(last * 1000),
        affected: play.affected,
        kind: play.kind,
        segments,
        startMs: segments[0].startMs,
        endMs: segments[segments.length - 1].endMs,
        context: enemiesAndTeammates(play.from, play.player.side, evidence),
      });
    }
    for (const [id, kills] of players) {
      const clutch = evidence?.clutch?.player.id === id ? evidence.clutch : undefined;
      const clutchKills =
        clutch && kills.filter((duel) => duel.seconds >= clutch.from && duel.seconds <= clutch.to);
      const confirmedClutch = clutchKills?.length ? clutch : undefined;
      const distinctOpponents = new Set(kills.map((duel) => duel.victim.id)).size;
      if (distinctOpponents >= 4) {
        clips.push(
          recordingHighlight(
            round,
            kills,
            distinctOpponents >= 5 ? "ace" : "multikill",
            evidence,
            confirmedClutch,
          ),
        );
        continue;
      }
      if (confirmedClutch && clutchKills?.length) {
        clips.push(recordingHighlight(round, clutchKills, "clutch", evidence, confirmedClutch));
      }
      const remaining = confirmedClutch ? kills.filter((duel) => duel.seconds < confirmedClutch.from) : kills;
      const groups: Duel[][] = [];
      for (const duel of remaining) {
        const group = groups.at(-1);
        const previous = group?.at(-1);
        if (group && previous && duel.seconds - previous.seconds <= 12 && duel.seconds - group[0].seconds <= 24) {
          group.push(duel);
        } else groups.push([duel]);
      }
      for (const group of groups) {
        const kind = group.length >= 2 ? "multikill" : group[0].style;
        if (kind) clips.push(recordingHighlight(round, group, kind, evidence));
      }
    }
  }
  return clips.sort(
    (a, b) =>
      compareHighlightQuality(a, b) ||
      b.kills - a.kills ||
      a.round - b.round ||
      a.momentMs - b.momentMs ||
      a.attackerId.localeCompare(b.attackerId),
  );
}

export function findReverseHighlights(
  roster: ReadonlySet<string>,
  evidence: ReadonlyMap<number, RecordingRoundEvidence>,
) {
  const clips: RecordingHighlight[] = [];
  for (const [round, details] of evidence) {
    const attempt = details.failedClutch;
    if (attempt && roster.has(attempt.player.id)) {
      const { player, kills, fights, from, to, opponents } = attempt;
      const segments = cutAroundEvents([from, ...kills, ...fights, to], details.endSeconds);
      clips.push({
        round,
        name: player.name,
        attackerId: player.id,
        side: player.side,
        kills: kills.length,
        clutch: opponents,
        startMs: segments[0].startMs,
        endMs: segments[segments.length - 1].endMs,
        momentMs: Math.round(to * 1000),
        weapons: [],
        kind: "failed-clutch",
        segments,
      });
    }
    for (const moment of details.reverse ?? []) {
      if (!roster.has(moment.player.id)) continue;
      const momentMs = Math.round(moment.seconds * 1000);
      const startMs = Math.max(0, Math.min(momentMs - 4500, (moment.firstShot ?? Infinity) * 1000 - 1400));
      const endMs = Math.min(momentMs + 2800, (details.endSeconds ?? Infinity) * 1000 + 1800);
      clips.push({
        round,
        name: moment.player.name,
        attackerId: moment.player.id,
        side: moment.player.side,
        kills: 0,
        startMs,
        endMs,
        momentMs,
        weapons: [],
        kind: moment.kind,
        affected: moment.affected,
        whiff: moment.whiff,
        segments: [{ startMs, endMs }],
      });
    }
  }
  return clips.sort((a, b) => a.round - b.round || a.momentMs - b.momentMs);
}
