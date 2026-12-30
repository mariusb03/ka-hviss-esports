import { useState } from "react";
import type { recapAwards } from "./recap";

type Card = {
  id: string;
  map: string;
  score: string;
  result: string;
  awards: ReturnType<typeof recapAwards>["scenes"];
};
function renderCard({ map, score, result, awards }: Card) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error();
  ctx.fillStyle = "#051922";
  ctx.fillRect(0, 0, 1200, 675);
  ctx.fillStyle = "#103640";
  ctx.beginPath();
  ctx.moveTo(640, 0);
  ctx.lineTo(1200, 0);
  ctx.lineTo(1200, 675);
  ctx.lineTo(390, 675);
  ctx.fill();
  const line = (text: string, x: number, y: number, size: number, color: string, width = 510) => {
    ctx.fillStyle = color;
    ctx.font = "italic 900 " + size + "px 'Barlow Condensed', sans-serif";
    ctx.fillText(text, x, y, width);
  };
  line("NUPIX  /  MATCH RECAP", 60, 83, 40, "#74efda");
  line(map.toUpperCase(), 60, 230, 96, "white");
  line(score, 60, 406, 179, "#ffd181", 410);
  line(result.toUpperCase(), 60, 494, 60, "white", 375);
  awards.forEach((a, i) => {
    const y = i * 175 + 117 + (3 - awards.length) * 87;
    line(a.title.toUpperCase(), 656, y, 32, "#ffd181");
    line(a.leaders.map((p) => p.name).join(" + "), 656, y + 64, 59, "white");
    line(a.stat, 656, y + 111, 34, "#7cf7dd");
  });
  line("NUPIX  /  CS2", 60, 625, 32, "#a4c9d3");
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject())));
}
export function RecapCard(props: Card) {
  const [failed, fail] = useState(false);
  async function save() {
    try {
      const file = new File([await renderCard(props)], "nupix-" + props.id + ".png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: props.map + " · " + props.score });
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) fail(true);
    }
  }
  return (
    <>
      <button type="button" onClick={() => void save()}>
        Share scorecard
      </button>
      {failed && <span role="status">Couldn’t share this card.</span>}
    </>
  );
}
