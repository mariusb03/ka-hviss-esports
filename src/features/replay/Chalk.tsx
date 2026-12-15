import { useId, useState } from "react";
type Line = { x: number; y: number; endX: number; endY: number; shape: string };
export function Chalk({ shape }: { shape: string }) {
  const marker = useId();
  const [lines, draw] = useState<Line[]>([]);
  const [current, start] = useState<Line>();
  function point(e: React.PointerEvent<SVGRectElement>) {
    const xy = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: xy.x, y: xy.y };
  }
  return (
    <g fill="none" stroke="#fff38a" strokeWidth="6">
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0L10 5L0 10Z" stroke="none" fill="#fff38a" />
        </marker>
      </defs>
      {(current ? [...lines, current] : lines).map(({ x, y, endX, endY, shape }, i) =>
        shape === "Circle" ? (
          <circle key={i} cx={x} cy={y} r={Math.hypot(endX - x, endY - y)} />
        ) : (
          <line
            key={i}
            x1={x}
            y1={y}
            x2={endX}
            y2={endY}
            markerEnd={shape === "Arrow" ? "url(#" + marker + ")" : undefined}
          />
        ),
      )}
      {shape && (
        <rect
          width="1024"
          height="1024"
          style={{ touchAction: "none", cursor: "crosshair" }}
          fill="transparent"
          stroke="none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const { x, y } = point(e);
            start({ x, y, endX: x, endY: y, shape });
          }}
          onPointerMove={(e) => {
            if (current) {
              const { x, y } = point(e);
              start({ ...current, endX: x, endY: y });
            }
          }}
          onPointerUp={() => {
            if (current) draw([...lines.slice(-49), current]);
            start(undefined);
          }}
          onPointerCancel={() => start(undefined)}
        />
      )}
    </g>
  );
}
