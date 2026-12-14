import { formatMapName, mapRadar } from "./match-format";
import type { Player } from "./players";
const photos = new Set(["mirage", "ancient", "nuke", "anubis", "dust2", "cache", "inferno"]);
export function mapPhoto(map?: string) {
  const name = formatMapName(map).toLowerCase();
  return photos.has(name) ? "/stage/" + name + ".webp" : (mapRadar(map) ?? "/nupix-icon.webp");
}
export function portrait(player: Player) {
  return player.image.replace("/players/", "/stage/");
}
