const key = "nupix:highlight-volume";
type Preference = { volume: number; muted: boolean };
let session: Preference | undefined;
export function restoreVolume(video: HTMLVideoElement | null) {
  if (!video) return;
  try {
    const prefs = session ?? JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      typeof prefs?.muted === "boolean" &&
      Number.isFinite(prefs.volume) &&
      prefs.volume >= 0 &&
      prefs.volume <= 1
    ) {
      video.muted = prefs.muted;
      video.volume = prefs.volume;
    }
  } catch {
    /* Some mobile browsers reserve volume for hardware controls. */
  }
}
export function rememberVolume({ volume, muted }: Preference) {
  session = { volume, muted };
  try {
    localStorage.setItem(key, JSON.stringify(session));
  } catch {
    /* keep it in memory */
  }
}
