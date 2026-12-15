export class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("HTTP " + status);
    this.status = status;
  }
}

const cache = new Map<string, { until: number; data: unknown }>();

// Only these public reads use the in-memory cache, timeout and single retry.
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
