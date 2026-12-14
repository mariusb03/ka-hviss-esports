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

const cache = new Map<string, { until: number; data: unknown }>();
export async function readJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const api = /^\/api\/(matches|ratings|player)(\?|$)/.test(url);
  const cached = cache.get(url);
  signal.throwIfAborted();
  if (cached && cached.until > Date.now()) return cached.data as T;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        signal: api ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : signal,
      });
      if (!response.ok) throw new HttpError(response.status);
      const data: T = await response.json();
      if (api) {
        if (cache.size >= 40) cache.delete(cache.keys().next().value!);
        cache.set(url, { data, until: Date.now() + 45000 });
      }
      return data;
    } catch (error) {
      if (!api || signal.aborted || attempt || (error instanceof HttpError && error.status < 500)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 700));
      signal.throwIfAborted();
    }
  }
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
