export type Player = {
  name: string;
  steamId: string;
  image: string;
  number: string;
  role: string;
};

export const players: Player[] = [
  {
    name: "Brotato",
    steamId: "76561198285667407",
    image: "/players/brotato.png",
    number: "01",
    role: "CS2 PLAYER",
  },
  {
    name: "Selnes",
    steamId: "76561198815099525",
    image: "/players/selnes.png",
    number: "02",
    role: "CS2 PLAYER",
  },
  {
    name: "Toonga",
    steamId: "76561198170149487",
    image: "/players/toonga.png",
    number: "03",
    role: "CS2 PLAYER",
  },
  {
    name: "Ewan M+cgregor",
    steamId: "76561198176454129",
    image: "/players/ewan-mcgregor.png",
    number: "04",
    role: "CS2 PLAYER",
  },
  {
    name: "Gutta",
    steamId: "76561198297944771",
    image: "/players/gutta.png",
    number: "05",
    role: "CS2 PLAYER",
  },
  {
    name: "PetterJY",
    steamId: "76561198390883769",
    image: "/players/petterjy.png",
    number: "06",
    role: "CS2 PLAYER",
  },
  {
    name: "evgiS",
    steamId: "76561198171470569",
    image: "/players/evgis.png",
    number: "07",
    role: "CS2 PLAYER",
  },
  {
    name: "Nøkken",
    steamId: "76561199196096381",
    image: "/players/nokken.png",
    number: "08",
    role: "CS2 PLAYER",
  },
];

export const playerIds: ReadonlySet<string> = new Set(
  players.map((player) => player.steamId),
);
