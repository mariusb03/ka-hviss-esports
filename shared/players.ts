export type Player = {
  name: string;
  steamId: string;
  image: string;
  number: string;
  role: string;
};

export const teamAdminSteamId = "76561198285667407";

export const players: Player[] = [
  {
    name: "Brotato",
    steamId: teamAdminSteamId,
    image: "/players/brotato.webp",
    number: "01",
    role: "CS2 PLAYER",
  },
  {
    name: "Selnes",
    steamId: "76561198815099525",
    image: "/players/selnes.webp",
    number: "02",
    role: "CS2 PLAYER",
  },
  {
    name: "Toonga",
    steamId: "76561198170149487",
    image: "/players/toonga.webp",
    number: "03",
    role: "CS2 PLAYER",
  },
  {
    name: "Ewan M+cgregor",
    steamId: "76561198176454129",
    image: "/players/ewan-mcgregor.webp",
    number: "04",
    role: "CS2 PLAYER",
  },
  {
    name: "Gutta",
    steamId: "76561198297944771",
    image: "/players/gutta.webp",
    number: "05",
    role: "CS2 PLAYER",
  },
  {
    name: "PetterJY",
    steamId: "76561198390883769",
    image: "/players/petterjy.webp",
    number: "06",
    role: "CS2 PLAYER",
  },
  {
    name: "evgiS",
    steamId: "76561198171470569",
    image: "/players/evgis.webp",
    number: "07",
    role: "CS2 PLAYER",
  },
  {
    name: "Nøkken",
    steamId: "76561199196096381",
    image: "/players/nokken.webp",
    number: "08",
    role: "CS2 PLAYER",
  },
];

export const playerIds: ReadonlySet<string> = new Set(players.map((player) => player.steamId));

export function uniquePlayerRows<T extends { steam64_id: string }>(rows: readonly T[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.steam64_id)) return false;
    seen.add(row.steam64_id);
    return true;
  });
}
