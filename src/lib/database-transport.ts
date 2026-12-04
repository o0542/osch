/** Retry only safe Data API reads, never authentication, RPCs or mutations. */
export function isRetryableDatabaseRead(input: RequestInfo | URL, init?: RequestInit) {
  const request = input instanceof Request ? input : undefined;
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  const url = new URL(request?.url ?? String(input));
  return (method === "GET" || method === "HEAD") && url.pathname.startsWith("/rest/v1/") && !url.pathname.startsWith("/rest/v1/rpc/");
}

type TransportOptions = {
  fetch: typeof fetch;
  wait: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, status?: number) => void;
};
const transientStatuses = new Set([429, 502, 503, 504]);

export async function fetchDatabase(input: RequestInfo | URL, init: RequestInit | undefined, options: TransportOptions): Promise<Response> {
  const safe = isRetryableDatabaseRead(input, init);
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  for (let attempt = 1; ; attempt++) {
    if (signal?.aborted) throw signal.reason;
    let status: number | undefined;
    try {
      const response = await options.fetch(input, init);
      if (!safe || !transientStatuses.has(response.status) || attempt >= 3) return response;
      status = response.status;
      await response.body?.cancel();
    } catch (error) {
      // A failed write may already have committed: never replay it automatically.
      if (!safe || attempt >= 3 || signal?.aborted || !(error instanceof TypeError)) throw error;
    }
    options.onRetry?.(attempt, status);
    await options.wait(100 * 2 ** (attempt - 1) + Math.floor(Math.random() * 100));
  }
}