import { players } from "./data/players.ts";

export const reviewTabs = [
  { path: "overview", label: "Overview" },
  { path: "stats", label: "Player stats" },
  { path: "duels", label: "Head to head" },
  { path: "rounds", label: "2D replay" },
  { path: "highlights", label: "Highlights" },
] as const;
export type MatchReviewTab = (typeof reviewTabs)[number]["path"];

function digits(value: string | null, length: number) {
  return value && value.length <= length && /^\d+$/.test(value) ? Number(value) : undefined;
}

export function parseRoute(view: string) {
  const [path, query] = view.split("?", 2);
  const params = new URLSearchParams(query);
  const map = params.get("map");
  const review =
    /^review-([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})(?:\/(stats|duels|rounds|highlights)(?:\/(\d+|reverse))?)?$/.exec(
      path.toLowerCase(),
    );
  if (review) {
    const [, id, section, part] = review;
    const tab = reviewTabs.find((item) => item.path === section)?.path ?? "overview";
    return {
      page: "review",
      active: "matches",
      props: {
        id,
        tab,
        round: tab === "rounds" ? digits(part, 3) : undefined,
        reverse: tab === "highlights" && part === "reverse",
        player: params.get("player") ?? undefined,
        highlightRound: digits(params.get("round"), 3),
        startMs: digits(params.get("at"), 9),
        sharedNote: params.get("note") ?? undefined,
      },
    } as const;
  }
  switch (path) {
    case "favorites":
      return { page: "favorites", active: "highlights" } as const;
    case "hub":
      return { page: "hub", active: "hub", tab: params.get("tab") ?? "overview" } as const;
    case "":
    case "home":
      return { page: "home", active: "home" } as const;
    case "matches":
    case "match-list":
      return { page: "matches", active: "matches" } as const;
    case "import":
      return { page: "import", active: "matches" } as const;
    case "steam-setup":
      return { page: "setup", active: "teams", invite: params.get("key") } as const;
    case "map-prep":
      return { page: "map-prep", active: "matches", map: map ?? undefined } as const;
    case "playbook":
      return {
        page: "playbook",
        active: "playbook",
        notes: params.get("view") === "notes",
        map: map ?? "",
        shared: params.get("share"),
      } as const;
    case "collections":
      return {
        page: "collections",
        active: "highlights",
        id: params.get("id"),
        share: params.get("share"),
      } as const;
    case "teams":
    case "ratings":
      return { page: "team", active: "teams", ratings: path === "ratings" } as const;
    case "leaderboards":
      return { page: "leaderboards", active: "leaderboards" } as const;
  }
  const [section, first, second] = path.split("/");
  if (section === "player")
    return { page: "player", active: "teams", player: players.find((p) => p.steamId === first) } as const;
  if (section === "compare") {
    const left = players.find((p) => p.steamId === first) ?? players[0];
    const right = players.find((p) => p.steamId === second && p !== left) ?? players.find((p) => p !== left);
    if (right) return { page: "compare", active: "teams", left, right } as const;
  }
  if (section === "highlights" || path === "replays") {
    const shared = /^highlights\/([\da-f-]{36})\/(\d+-\d+(?:-\d+)?)$/i.exec(path);
    return {
      page: "highlights",
      active: "highlights",
      clip: shared
        ? { id: shared[1].toLowerCase(), key: shared[2] }
        : path.startsWith("highlights/")
          ? null
          : undefined,
      match: params.get("match") ?? "",
      reverse: params.get("view") === "reverse",
    } as const;
  }
  return { page: "matches", active: "matches" } as const;
}
export type Route = ReturnType<typeof parseRoute>;
