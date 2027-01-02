export class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("HTTP " + status);
    this.status = status;
  }
}

export const historyUrl = "/api/matches?scope=leaderboards";
const publicApi = /^\/api\/(matches|ratings|player)(\?|$)/;
type ReadResult<T> = { data: T; until: number; blocked?: boolean; partial: boolean };
type Flight = {
  controller: AbortController;
  readers: number;
  result: Promise<ReadResult<unknown>>;
};
const cache = new Map<string, ReadResult<unknown>>();
const pending = new Map<string, Flight>();

export function invalidateHistory() {
  cache.delete(historyUrl);
}

function backoff(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, 700);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

async function fetchPublic(url: string, controller: AbortController): Promise<ReadResult<unknown>> {
  const history = url === historyUrl;
  const started = performance.now();
  // The same deadline covers both attempts, the backoff and response body reads.
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(history ? 8_000 : 15_000)]);
  for (let attempt = 0; ; attempt++) {
    let response: Response | undefined;
    try {
      response = await fetch(url, { signal });
      if (!response.ok) throw new HttpError(response.status);
      const data: unknown = await response.json();
      signal.throwIfAborted();
      const partial =
        response.headers.get("X-Nupix-History") === "partial" || response.headers.get("X-Nupix-Partial") === "1";
      const blocked = /\b(no-store|no-cache)\b/i.test(response.headers.get("Cache-Control") ?? "");
      const reusable =
        !partial &&
        !blocked &&
        data != null &&
        (!Array.isArray(data) || data.length > 0) &&
        (!(history || url === "/api/matches?limit=18") || Array.isArray(data)) &&
        (url !== "/api/ratings" ||
          (typeof data === "object" &&
            "players" in data &&
            Array.isArray(data.players) &&
            data.players.length > 0));
      const entry = { data, partial, ...(blocked ? { blocked } : {}), until: reusable ? Date.now() + 45_000 : 0 };
      if (reusable) {
        if (cache.size >= 40) cache.delete(cache.keys().next().value!);
        cache.set(url, entry);
      }
      return entry;
    } catch (error) {
      signal.throwIfAborted();
      // Only fast transient failures leave time for a meaningful second request.
      const transient =
        error instanceof HttpError
          ? error.status >= 500 && error.status !== 504 && !response?.headers.has("Retry-After")
          : error instanceof TypeError;
      if (history || attempt || !transient || performance.now() - started >= 2_000) throw error;
      await backoff(signal);
      signal.throwIfAborted();
    }
  }
}

// A reader owns its cancellation, while the last reader owns the underlying request.
function subscribe(flight: Flight, signal: AbortSignal) {
  flight.readers++;
  return new Promise<ReadResult<unknown>>((resolve, reject) => {
    function cancel() {
      if (--flight.readers === 0) flight.controller.abort(signal.reason);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    flight.result.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}

export async function readJsonResult<T>(url: string, signal: AbortSignal): Promise<ReadResult<T>> {
  signal.throwIfAborted();
  if (!publicApi.test(url)) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new HttpError(response.status);
    return { data: await response.json(), until: 0, partial: false };
  }
  const cached = cache.get(url);
  if (cached && cached.until > Date.now()) return cached as ReadResult<T>;
  cache.delete(url);
  let flight = pending.get(url);
  if (!flight || flight.controller.signal.aborted) {
    const controller = new AbortController();
    const result = fetchPublic(url, controller).finally(() => {
      if (pending.get(url)?.controller === controller) pending.delete(url);
    });
    flight = { controller, result, readers: 0 };
    pending.set(url, flight);
  }
  return (await subscribe(flight, signal)) as ReadResult<T>;
}

export async function readJson<T>(url: string, signal: AbortSignal): Promise<T> {
  return (await readJsonResult<T>(url, signal)).data;
}
