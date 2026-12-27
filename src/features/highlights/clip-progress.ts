export type Viewing = { position: number; duration: number; complete: boolean };
export const rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
export function playbackRate() {
  try {
    const rate = Number(localStorage.getItem("nupix:clip-speed"));
    if (rates.includes(rate)) return rate;
  } catch {
    /* optional */
  }
  return 1;
}
export function rememberRate(rate: number) {
  if (!rates.includes(rate)) return;
  try {
    localStorage.setItem("nupix:clip-speed", String(rate));
  } catch {
    /* optional */
  }
}
export function clipProgress(src: string): Viewing | undefined {
  try {
    const value = JSON.parse(localStorage.getItem("nupix:progress:" + src) ?? "null");
    if (
      value &&
      Number.isFinite(value.position) &&
      value.position >= 0 &&
      Number.isFinite(value.duration) &&
      value.duration > 0 &&
      value.position <= value.duration &&
      typeof value.complete === "boolean"
    )
      return value;
  } catch {
    /* optional */
  }
}
export function resumePoint(src: string, duration: number) {
  try {
    const record = clipProgress(src);
    if (record?.complete) return 0;
    const t = record?.position ?? Number(localStorage.getItem("watch:" + src));
    if (Number.isFinite(t) && t > 0 && t < duration - 1) return t;
  } catch {
    /* optional */
  }
  return 0;
}
export function saveProgress(src: string, position: number, duration: number, complete = false) {
  if (
    !Number.isFinite(position) ||
    !Number.isFinite(duration) ||
    position < 0 ||
    duration <= 0 ||
    position > duration
  )
    return;
  try {
    localStorage.setItem("nupix:progress:" + src, JSON.stringify({ position, duration, complete }));
    localStorage.setItem("watch:" + src, complete ? "0" : String(Math.floor(position)));
    window.dispatchEvent(new CustomEvent("nupix:progress", { detail: src }));
  } catch {
    /* optional */
  }
}
