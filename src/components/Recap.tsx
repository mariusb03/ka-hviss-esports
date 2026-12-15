import { useRef, useEffect, useState } from "react";
import { renderClips } from "../replay/studio";
export default function Recap({ slides }: { slides: { label: string; value: string }[] }) {
  const [omit, change] = useState<string[]>([]);
  const chosen = slides.filter((s) => !omit.includes(s.label));
  const task = useRef<AbortController | null>(null),
    [status, set] = useState("");
  useEffect(() => () => task.current?.abort(), []);
  return (
    <>
      <details className="recap-options">
        <summary>
          Export slides · {chosen.length}/{slides.length}
        </summary>
        {slides.map((s) => (
          <label key={s.label}>
            <input
              type="checkbox"
              checked={!omit.includes(s.label)}
              onChange={() =>
                change(omit.includes(s.label) ? omit.filter((v) => v !== s.label) : [...omit, s.label])
              }
            />
            {s.label}
          </label>
        ))}
      </details>
      <button
        disabled={!chosen.length && status !== "Cancel recap export"}
        onClick={async () => {
          if (task.current) {
            task.current.abort();
            return;
          }
          task.current = new AbortController();
          set("Cancel recap export");
          try {
            await renderClips([], false, task.current.signal, set, { slides: chosen });
            set("Download again");
          } catch (e) {
            set(String(e) + " · Retry");
          } finally {
            task.current = null;
          }
        }}
      >
        {status || "↓ Recap video"}
      </button>
    </>
  );
}
