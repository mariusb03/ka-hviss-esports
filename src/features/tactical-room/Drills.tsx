import { flashReview, drills, type report } from "./evidence";
import { roundMomentLink } from "../../replay/round-insights";
export function Drills({ rows }: { rows: ReturnType<typeof report>["rows"] }) {
  const picks = drills(rows);
  const flashes = flashReview(rows);
  if (!picks.length && !flashes.thrown) return null;
  return (
    <section className="tac-drills" aria-label="Tactical drills">
      {flashes.thrown > 0 && (
        <div>
          <b>Flash efficiency · full matches</b>
          <p>
            {flashes.thrown} thrown · {flashes.foes} enemy hits · {flashes.friends} friendly hits
          </p>
          {flashes.friends > 0 && flashes.friends >= flashes.foes && (
            <p>Call the pop before the peek. Check the utility layer for timing.</p>
          )}
        </div>
      )}
      {picks.map((p) => (
        <div key={p.label}>
          <b>
            {p.label} · lost {p.losses.length}/{p.n}
          </b>
          <p>{p.call}</p>
          {p.losses.slice(0, 3).map(({ s, ms }) => (
            <a key={s.key + ":" + s.round} href={roundMomentLink(s.key, s.round, ms - 3500)}>
              {s.game.finishedAt.slice(5, 10)} · R{s.round} ↗
            </a>
          ))}
        </div>
      ))}
    </section>
  );
}
