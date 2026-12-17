import { useRef, useState, type ReactNode } from "react";

const bound = (n: number, max: number) => Math.max(0, Math.min(n, max));

export function RadarViewport({
  box,
  label,
  floor,
  drawing,
  children,
}: {
  box: string;
  label: string;
  floor: string;
  drawing: boolean;
  children: ReactNode;
}) {
  const [left, top, width, height] = box.split(" ").map(Number);
  const [{ zoom, x, y }, move] = useState({ zoom: 1, x: 0.5, y: 0.5 });
  const drag = useRef<{ id: number; x: number; y: number; unit: number } | null>(null);
  const span = 1 / zoom;
  const dx = bound(x - span / 2, 1 - span),
    dy = bound(y - span / 2, 1 - span);
  function pan(a: number, b: number) {
    move({ zoom, x: bound(dx + a, 1 - span) + span / 2, y: bound(dy + b, 1 - span) + span / 2 });
  }
  function scale(next: number) {
    drag.current = null;
    move({ zoom: next, x: dx + span / 2, y: dy + span / 2 });
  }
  const enabled = zoom > 1 && !drawing;
  return (
    <div className="radar-viewport">
      <svg
        viewBox={[left + dx * width, top + dy * height, width * span, height * span].join(" ")}
        className="round-playback__map"
        role="img"
        aria-label={label}
        data-floor={floor}
        style={enabled ? { touchAction: "none", cursor: "grab" } : undefined}
        onPointerDown={(e) => {
          if (!enabled || e.button !== 0 || !e.isPrimary) return;
          const unit = e.currentTarget.getScreenCTM()?.a;
          if (!unit) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, unit };
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerMove={(e) => {
          const p = drag.current;
          if (!enabled || !p || p.id !== e.pointerId) return;
          pan((p.x - e.clientX) / p.unit / width, (p.y - e.clientY) / p.unit / height);
          p.x = e.clientX;
          p.y = e.clientY;
        }}
      >
        {children}
      </svg>
      <div
        role="group"
        aria-label={label + " zoom"}
        className="radar-zoom"
        onKeyDown={(e) => {
          if (!enabled) return;
          const offset = (
            { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowRight: [1, 0] } as Record<
              string,
              number[]
            >
          )[e.key];
          if (offset) {
            e.stopPropagation();
            e.preventDefault();
            pan((offset[0] * span) / 5, (offset[1] * span) / 5);
          }
        }}
      >
        <button type="button" aria-label="Zoom out" disabled={zoom === 1} onClick={() => scale(zoom - 0.5)}>
          −
        </button>
        <button
          type="button"
          aria-label="Reset map zoom"
          title="Reset zoom · Drag map or use arrow keys here to pan"
          onClick={() => scale(1)}
        >
          {zoom}×
        </button>
        <button type="button" aria-label="Zoom in" disabled={zoom === 3} onClick={() => scale(zoom + 0.5)}>
          +
        </button>
      </div>
    </div>
  );
}
