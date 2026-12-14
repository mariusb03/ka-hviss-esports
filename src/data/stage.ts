import { formatMapName, mapRadar } from "./match-format";
import type { Player } from "./players";
const photos = new Set(["mirage", "ancient", "nuke", "anubis", "dust2", "cache", "inferno"]);
export function mapPhoto(map?: string) {
  const name = formatMapName(map).toLowerCase();
  return photos.has(name) ? "/stage/" + name + ".webp" : (mapRadar(map) ?? "/nupix-icon.webp");
}
export function portrait(player: Player) {
  const src = player.image.replace("/players/", "/stage/");
  // Match the silhouette to the same top-centered crop as the portrait.
  const mask = src.replace(/\.webp$/, ".svg");
  return { src, style: { mask: `url("${mask}") center top / cover no-repeat` } };
}
