import { useRef, useEffect, useState } from "react";
import { renderClips } from "../replay/studio";
export default function Recap({ slides }: { slides: { label: string; value: string }[] }) {
  const task = useRef<AbortController | null>(null),
    [status, set] = useState("");
  useEffect(() => () => task.current?.abort(), []);
  return (
    <button
      onClick={async () => {
        if (task.current) {
          task.current.abort();
          return;
        }
        task.current = new AbortController();
        set("Cancel recap export");
        try {
          await renderClips([], false, task.current.signal, set, { slides });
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
  );
}
