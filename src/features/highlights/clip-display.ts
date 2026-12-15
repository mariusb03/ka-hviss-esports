import { highlightTitle } from "../../replay/video-format";
import type { PublishedHighlight } from "../../replay/videos";

const dateFormat = { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" } as const;
export const matchDate = new Intl.DateTimeFormat("en-GB", dateFormat);
export const matchTime = new Intl.DateTimeFormat("en-GB", { ...dateFormat, hour: "2-digit", minute: "2-digit" });
export function clipName(clip: PublishedHighlight) {
  return `${clip.player} · ${highlightTitle(clip)}`;
}
