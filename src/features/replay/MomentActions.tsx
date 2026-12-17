import { useState, type RefObject } from "react";
import ShareLink from "../../components/ShareLink";
import { roundMomentLink } from "../../replay/round-insights";
import { roundClock } from "../../replay/clock";

async function raster(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true);
  if (!(clone instanceof SVGSVGElement)) throw Error("No SVG");
  const nodes = svg.querySelectorAll("*");
  clone.querySelectorAll("*").forEach((el, i) => {
    const styles = getComputedStyle(nodes[i]);
    for (const property of [
      "fill",
      "stroke",
      "stroke-width",
      "stroke-dasharray",
      "opacity",
      "font-size",
      "font-weight",
      "font-family",
      "text-anchor",
      "paint-order",
      "stroke-linejoin",
      "stroke-linecap",
      "fill-opacity",
      "stroke-opacity",
    ]) {
      el.setAttribute(property, styles.getPropertyValue(property));
    }
  });
  clone.setAttribute("width", "1024");
  clone.setAttribute("height", "1024");
  const radar = clone.querySelector("image");
  if (radar) {
    const terrain = new Image();
    terrain.src = radar.href.baseVal;
    await terrain.decode();
    const base = document.createElement("canvas");
    base.width = base.height = 1024;
    base.getContext("2d")!.drawImage(terrain, 0, 0, 1024, 1024);
    radar.setAttribute("href", base.toDataURL());
  }
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  await img.decode();
  return img;
}

export function MomentActions({
  panel,
  round,
  ms,
  id,
  pause,
}: {
  panel: RefObject<HTMLDivElement | null>;
  round: number;
  ms: number;
  id: string;
  pause: () => void;
}) {
  const [state, set] = useState<"ready" | "saving" | "error">("ready");
  async function save() {
    pause();
    set("saving");
    try {
      const maps = Array.from(panel.current!.querySelectorAll<SVGSVGElement>(".primary-map svg[data-floor]"));
      if (!maps.length) throw Error("No map");
      const canvas = document.createElement("canvas");
      canvas.width = 1024 * maps.length;
      canvas.height = 1120;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#071a27";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const labels = maps.map((m) => m.getAttribute("aria-label"));
      const images = await Promise.all(maps.map(raster));
      images.forEach((img, i) => {
        ctx.drawImage(img, 1024 * i, 96);
        ctx.fillStyle = "#8deafa";
        ctx.font = "bold 32px sans-serif";
        ctx.fillText(
          "NUPIX   /   " + labels[i]?.toUpperCase() + "   /   R" + round + "   /   " + roundClock(ms),
          1024 * i + 32,
          60,
        );
      });
      const link = document.createElement("a");
      link.download = "nupix-" + id + "-r" + round + "-" + Math.round(ms) + ".png";
      link.href = canvas.toDataURL();
      link.click();
      set("ready");
    } catch {
      set("error");
    }
  }
  return (
    <>
      <div onClickCapture={pause}>
        <ShareLink href={roundMomentLink(id, round, ms)} label="Share moment" subject="Share replay moment" />
      </div>
      <button type="button" className="surface-button" disabled={state === "saving"} onClick={save}>
        {state === "saving" ? "Saving…" : "Save map PNG"}
      </button>
      {state === "error" && <small role="alert">Couldn’t export this map. Try sharing the moment instead.</small>}
    </>
  );
}
