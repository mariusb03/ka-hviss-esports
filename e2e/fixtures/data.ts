import { comparison, playerReport } from "../../server/application/playerService.ts";
import type { PlayerApiResponse } from "../../server/domain/playerReport.ts";
import { players } from "../../shared/players.ts";
import type { RosterRating } from "../../shared/premier.ts";
import type { Room, RoomEntry } from "../../src/features/team-room/room-api.ts";

export const [brotato, selnes, toonga] = ["Brotato", "Selnes", "Toonga"].map(
  (name) => players.find((player) => player.name === name)!,
);
export const replayId = "93daa733-c6c3-4ded-b302-ae76d4909e2c";
export const sharedClip = { id: replayId, key: "13-11141" };
export const clipRoute = "/#highlights/" + sharedClip.id + "/" + sharedClip.key;
export const replayRoute = "/#review-" + replayId;
export const roomRoute = "/#hub?tab=room";
export const testDate = "2026-12-16T12:00:00Z";
export const recentFeed: PlayerApiResponse["matches"] = [
  {
    id: replayId,
    finished_at: "2026-12-10T11:30:00Z",
    data_source: "matchmaking",
    map_name: "de_nuke",
    team_scores: [
      { team_number: 2, score: 13 },
      { team_number: 3, score: 7 },
    ],
    stats: [brotato, selnes].map((player, index) => ({
      steam64_id: player.steamId,
      name: player.name,
      initial_team_number: 2,
      total_kills: index ? 17 : 0,
      total_deaths: 10,
      total_assists: 3,
      total_hs_kills: 0,
      kd_ratio: index ? 1.7 : 0,
      leetify_rating: index ? 0.19 : 0,
      dpr: index ? undefined : 0,
    })),
  },
  {
    id: "11111111-1111-4111-8111-111111111111",
    finished_at: "2026-12-09T10:30:00Z",
    data_source: "matchmaking",
    map_name: "de_mirage",
    stats: [
      {
        steam64_id: brotato.steamId,
        name: brotato.name,
        initial_team_number: 2,
        total_kills: 0,
        total_deaths: 5,
        total_assists: 0,
        total_hs_kills: 0,
        kd_ratio: 0,
        leetify_rating: null,
      },
    ],
  },
];

export const history = [
  ...Array.from({ length: 8 }, (_, index) => ({
    id: "fixture-history-" + index,
    key: "fixture-history-" + index,
    finishedAt: new Date(Date.UTC(2026, 10, 18 + index, 11)).toISOString(),
    source: "matchmaking",
    map: index % 2 ? "de_mirage" : "de_nuke",
    teamScore: index % 2 ? [4, 13] : [13, 5],
    stats: recentFeed[0].stats,
  })),
  {
    id: "fixture-early-match",
    key: "fixture-early-match",
    finishedAt: "2026-06-05T11:00:00Z",
    source: "matchmaking",
    map: "de_nuke",
    teamScore: [13, 7],
    stats: [
      { ...recentFeed[0].stats[0], total_kills: 21, leetify_rating: 0.37 },
      { ...recentFeed[0].stats[1], total_kills: 10, leetify_rating: 0 },
    ],
  },
];

function input(id: string): PlayerApiResponse {
  return {
    profile: {
      name: players.find((player) => player.steamId === id)?.name ?? "Fixture player",
      steam64_id: id,
      ranks: { premier: id === toonga.steamId ? 15150 : 18200, leetify: null, faceit: null, faceit_elo: null },
      rating: { aim: 0, utility: 41 },
      recent_matches: recentFeed.map((match, index) => ({
        id: match.id,
        finished_at: match.finished_at,
        map_name: match.map_name,
        outcome: index ? "loss" : "win",
        rank_type: 11,
        rank: (id === toonga.steamId ? 15150 : 18200) - 200 * index,
        leetify_rating: index ? 0.19 : 0,
      })),
    },
    matches: recentFeed,
  };
}

export function playerFixture(id: string, view: string | null) {
  return view === "comparison" ? comparison(input(id), id) : playerReport(input(id), id, Date.parse(testDate));
}

export const ratings: RosterRating[] = [brotato, selnes, toonga].map((player, index) => ({
  name: player.name,
  steamId: player.steamId,
  currentRating: 18000 - 1000 * index,
  history: recentFeed.toReversed().map((match, offset) => ({
    id: match.id,
    date: match.finished_at,
    mapName: match.map_name,
    rating: 17700 - 1000 * index + 300 * offset,
    outcome: offset ? "win" : "loss",
  })),
  overview: { aim: 0, utility: null, recentLeetify: 0 },
}));

export const oldPick: RoomEntry = {
  id: "fixture-pick",
  owner: brotato.steamId,
  kind: "pick",
  ref: "2026-06-05",
  created: "2026-06-05T10:00:00Z",
  body: JSON.stringify(["true", brotato.steamId, brotato.steamId, "20", brotato.steamId, "false"]),
};

export function roomFixture(items: RoomEntry[] = [oldPick]): Room {
  return { enabled: true, id: brotato.steamId, items };
}
