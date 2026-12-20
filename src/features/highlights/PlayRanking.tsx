import type { CSSProperties } from "react";
import { highlightMerit, playBreakdown } from "../../replay/highlight-quality";
import type { ReplayVideo } from "../../replay/video-format";

export default function PlayRanking({ clip }: { clip: ReplayVideo }) {
  const parts = playBreakdown(clip);
  if (!parts) return null;
  const factors = [
    ["Round impact", parts.swing],
    ["Execution", parts.technique],
    ["Difficulty", parts.difficulty],
    ["Team play", parts.tactics],
    ["Rarity", parts.uncommon],
    ["Personal bonus", parts.personal],
  ] as const;
  return (
    <details className="play-ranking">
      <summary>Why this play · {highlightMerit(clip).toFixed(1)} pts</summary>
      <p>Nupix ranks plays using editorial points. Longer bars mean more points toward this ranking.</p>
      <dl>
        {factors
          .filter(([, points]) => points > 0)
          .map(([label, points]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <i aria-hidden="true" style={{ "--points": (points / 30) * 100 + "%" } as CSSProperties} />
                {points.toFixed(1)}
              </dd>
            </div>
          ))}
      </dl>
      <p>
        {clip.kind === "ninja-defuse"
          ? "A ninja defuse earns full objective credit."
          : clip.context?.swing != null
            ? "Impact uses the estimated round odds gained at the player’s eliminations."
            : "No odds data for this play. Impact uses clutch, flash setup or kill count instead."}
      </p>
      {parts.personal > 0 && (
        <p>The personal bonus compares this play with at least five earlier clips by this player.</p>
      )}
    </details>
  );
}
