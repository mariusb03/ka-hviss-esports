import { players } from "./players";
const key = "nupix:me";
let temporary: string | undefined;

export function preference() {
  if (temporary !== undefined) return temporary;
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
export function identity() {
  const id = preference();
  return players.find((player) => player.steamId === id);
}
export function rememberPlayer(id: string) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
    temporary = undefined;
    return true;
  } catch {
    temporary = id;
    return false;
  }
}
