export default function Export({ title, lines }: { title: string; lines: string[] }) {
  return (
    <button
      onClick={() => {
        const canvas = document.createElement("canvas");
        canvas.width = 1200;
        canvas.height = Math.max(675, 295 + lines.length * 54);
        const ctx = canvas.getContext("2d")!;
        const wash = ctx.createLinearGradient(0, 0, 1200, 650);
        wash.addColorStop(0, "#102e44");
        wash.addColorStop(1, "#041017");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffb777";
        ctx.font = "bold 28px sans-serif";
        ctx.fillText("NUPIX   /   COUNTER-STRIKE 2", 65, 75);
        ctx.fillStyle = "#9decff";
        ctx.font = "italic 900 78px sans-serif";
        ctx.fillText(title, 65, 190, 1070);
        ctx.fillStyle = "white";
        ctx.font = "bold 34px sans-serif";
        lines.forEach((s, i) => ctx.fillText(s, 65, 266 + i * 54, 1070));
        const a = document.createElement("a");
        a.download = "Nupix.png";
        a.href = canvas.toDataURL();
        a.click();
      }}
    >
      Download card ↓
    </button>
  );
}
