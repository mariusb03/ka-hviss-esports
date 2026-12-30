import { uniquePlayerRows } from "../../shared/players.ts";
import { validTeamScores } from "../../shared/match-scores.ts";
import type { CompetitionPlayer } from "../replay/competition.ts";
import { normalizeDemoName, type Combatant, type Review, type Round } from "../replay/review.ts";
import { formatExtraStat, lookupReplayRow } from "./extra-match-stats.ts";
import { scoreboardStats, type ScoreboardPlayer, type ScoreboardStat } from "./match-scoreboard.ts";
import { players } from "./players.ts";
import { matchTeams, teamPlayers, type TeamMatch } from "./team-match.ts";

const rosterByName = new Map(players.map((player) => [normalizeDemoName(player.name), player.steamId]));
const sideNumber = { T: 2, CT: 3 };

export const competitionColumns: readonly ScoreboardStat[] = [
  {
    id: "opening-wins",
    label: "Open W",
    name: "Opening duels won",
    read: (player) => player.competition?.openingWins,
  },
  {
    id: "opening-losses",
    label: "Open L",
    name: "Opening duels lost",
    read: (player) => player.competition?.openingLosses,
    lowerIsBetter: true,
  },
  { id: "clutch-wins", label: "Clutches", name: "Clutch wins", read: (player) => player.competition?.clutchWins },
];

export const reviewColumns = scoreboardStats.filter(
  (column) => !["kd", "headshots", "time-to-damage"].includes(column.id),
);

export const aimComparison: readonly ScoreboardStat[] = [
  {
    id: "spotted-accuracy",
    label: "Spotted accuracy",
    name: "Accuracy on spotted enemies",
    read: (player) => player.accuracy_enemy_spotted,
    format: (value) => formatExtraStat(value, "percent"),
  },
  ...scoreboardStats.filter((column) => column.id === "time-to-damage"),
  {
    id: "counter-strafe",
    label: "Counter-strafing",
    name: "Good counter-strafes",
    read: (player) => player.counter_strafing_shots_good_ratio,
    format: (value) => formatExtraStat(value, "percent"),
  },
];

export const impactComparison: readonly ScoreboardStat[] = [
  {
    id: "survived",
    label: "Rounds survived",
    read: (player) => player.rounds_survived_percentage,
    format: (value) => formatExtraStat(value, "percent"),
  },
  { id: "flash-assists", label: "Flash assists", read: (player) => player.flash_assist },
  ...competitionColumns,
];

function demoLineup(review?: Review, officialRounds?: number) {
  const rounds = review?.rounds ?? [];
  if (
    !rounds.length ||
    rounds.some((round, index) => round.number !== index + 1 || !round.economy?.winner) ||
    (officialRounds !== undefined && rounds.length !== officialRounds)
  )
    return [];

  const starters = rounds[0].economy!.players;
  const lineup = new Map<string, ScoreboardPlayer>();
  const ambiguous = new Set<string>();
  for (const { name, side } of starters) {
    const key = normalizeDemoName(name);
    if (lineup.has(key)) ambiguous.add(key);
    lineup.set(key, {
      name,
      steam64_id: rosterByName.get(key) ?? `demo-${side}-${key}`,
      initial_team_number: sideNumber[side],
      total_kills: 0,
      total_deaths: 0,
      total_assists: 0,
      leetify_rating: null,
    });
  }
  for (const round of rounds) {
    const seen = new Set<string>();
    for (const player of round.economy!.players) {
      const key = normalizeDemoName(player.name);
      if (seen.has(key)) ambiguous.add(key);
      seen.add(key);
      const total = lineup.get(key);
      if (!total) continue;
      total.total_kills += player.kills;
      total.total_deaths += player.deaths;
      total.total_assists += player.assists;
    }
  }
  return [...lineup].flatMap(([key, player]) =>
    ambiguous.has(key)
      ? []
      : [
          {
            ...player,
            kd_ratio: player.total_deaths > 0 ? player.total_kills / player.total_deaths : undefined,
          },
        ],
  );
}

function roundSide(round: Round, mainPlayers: ScoreboardPlayer[], opponentPlayers: ScoreboardPlayer[]) {
  const main = new Set(mainPlayers.map((player) => normalizeDemoName(player.name)));
  const opponent = new Set(opponentPlayers.map((player) => normalizeDemoName(player.name)));
  const votes = { CT: 0, T: 0 };
  for (const player of round.economy?.players ?? []) {
    const name = normalizeDemoName(player.name);
    if (main.has(name) === opponent.has(name)) continue;
    const side = main.has(name) ? player.side : player.side === "CT" ? "T" : "CT";
    votes[side]++;
  }
  return votes.CT > votes.T ? "CT" : votes.T > votes.CT ? "T" : undefined;
}

export type ReviewRound = { number: number; side?: Combatant["side"]; winner?: "main" | "opponent" };

export function buildMatchReview(
  id: string,
  summary?: TeamMatch,
  demo?: Review,
  competition?: readonly CompetitionPlayer[],
) {
  const official = (summary?.stats ?? []).map((player, index) => ({
    ...player,
    name:
      player.name?.trim() || players.find((p) => p.steamId === player.steam64_id)?.name || "Player " + (index + 1),
  }));
  const officialScores = validTeamScores(summary?.team_scores);
  const officialRounds = officialScores ? officialScores[0].score + officialScores[1].score : undefined;
  const recovered = demoLineup(demo, officialRounds).filter(
    (player) =>
      !official.some(
        (row) =>
          row.steam64_id === player.steam64_id ||
          (row.initial_team_number === player.initial_team_number &&
            normalizeDemoName(row.name) === normalizeDemoName(player.name)),
      ),
  );
  const stats = [...official, ...recovered].map((player) => ({
    ...player,
    competition: lookupReplayRow(player, competition),
  }));
  const match = {
    id,
    stats,
    map_name: summary?.map_name ?? demo?.map ?? "",
    finished_at: summary?.finished_at ?? "",
    data_source: summary?.data_source ?? "",
    // These side numbers keep the lineups visible when score metadata is missing.
    team_scores: officialScores ?? [
      { team_number: 2, score: 0 },
      { team_number: 3, score: 0 },
    ],
  } satisfies TeamMatch;
  // Recovered demo names may complete the lineup but must not override official side evidence.
  const { main, opponent } = matchTeams(summary ? { ...match, stats: official } : match);
  const oriented = !!main;
  const mainPlayers = oriented ? teamPlayers(match, main.team_number) : stats;
  const opponentPlayers = opponent ? teamPlayers(match, opponent.team_number) : [];
  // Keep the full field in Details without guessing a winner or a roster side.
  const sides = match.team_scores;
  const field = { ...match, stats: uniquePlayerRows(stats) };
  const detailTeams = (main && opponent ? [main, opponent] : sides).map((side, index) => ({
    ranked: true,
    name: oriented ? (index === 0 ? "Nupix side" : "Opponents") : "Team " + (index + 1),
    rows: teamPlayers(field, side.team_number),
  }));
  detailTeams.push({
    name: "Side unknown",
    ranked: false,
    rows: field.stats.filter((row) => !sides.some((side) => side.team_number === row.initial_team_number)),
  });
  const rounds: ReviewRound[] = (demo?.rounds ?? []).map((round) => {
    const side = oriented ? roundSide(round, mainPlayers, opponentPlayers) : undefined;
    const winner =
      side && round.economy?.winner ? (round.economy.winner === side ? "main" : "opponent") : undefined;
    return { number: round.number, side, winner };
  });
  const demoScore =
    !summary && rounds.length && rounds.every((round, index) => round.number === index + 1 && round.winner);
  const mainScore = summary
    ? officialScores && main?.score
    : demoScore
      ? rounds.filter((round) => round.winner === "main").length
      : undefined;
  const opponentScore = summary
    ? officialScores && opponent?.score
    : demoScore
      ? rounds.filter((round) => round.winner === "opponent").length
      : undefined;
  const outcome =
    mainScore === undefined || opponentScore === undefined
      ? undefined
      : mainScore > opponentScore
        ? "Win"
        : mainScore < opponentScore
          ? "Loss"
          : "Draw";
  return {
    oriented,
    detailTeams: detailTeams.filter((t) => t.rows.length),
    mainPlayers,
    opponentPlayers,
    recovered: new Set(recovered.map((player) => player.steam64_id)),
    rounds,
    mainScore,
    opponentScore,
    outcome,
  };
}
