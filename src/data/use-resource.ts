import { useEffect, useState } from "react";

type Loader<T> = (signal: AbortSignal) => Promise<T>;
type Result<T> = { source: Loader<T> | string; data?: T; error?: Error };

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("HTTP " + status);
    this.status = status;
  }
}

export async function readJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new HttpError(response.status);
  return response.json();
}

// Pass a URL or a stable loader. An absent source skips loading, e.g. an unpublished demo.
export function useResource<T>(source?: Loader<T> | string) {
  const [result, setResult] = useState<Result<T>>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(resource: Loader<T> | string) {
      try {
        const data = await (typeof resource === "string" ? readJson<T>(resource, signal) : resource(signal));
        if (!signal.aborted) setResult({ source: resource, data });
      } catch (error) {
        if (!signal.aborted)
          setResult({ source: resource, error: error instanceof Error ? error : new Error("Load failed") });
      }
    }
    void load(source);
    return () => controller.abort();
  }, [source, attempt]);

  const current = result?.source === source ? result : undefined;
  function retry() {
    setResult(undefined);
    setAttempt((value) => value + 1);
  }
  return { data: current?.data, error: current?.error, loading: Boolean(source && !current), retry };
}
