import { catalogQuery, scanWindows } from "./scope.js";
import { readMarkets, readHistory } from "./feed.js";

export async function historyFor(token, signal) {
  if (import.meta.env.MODE === "android")
    return readHistory(token, signal, "/data/");
  const response = await fetch(
    "/api/history?token=" + encodeURIComponent(token),
    { signal },
  );
  if (!response.ok) throw Error();
  return response.json();
}

export async function request(query, parent) {
  const timeout = AbortSignal.timeout(22000);
  const signal =
    parent && AbortSignal.any ? AbortSignal.any([timeout, parent]) : timeout;
  if (import.meta.env.MODE === "android")
    return readMarkets(new URLSearchParams(query), signal, "/data/");
  const r = await fetch("/api/markets?" + query, {
    signal,
    cache: "no-store",
  });
  if (!r.ok) throw Error();
  return r.json();
}

// Limit simultaneous requests even when a scan spans hundreds of pages.
async function parallel(parts, signal, run) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.throwIfAborted();
  signal?.addEventListener("abort", cancel);
  let next = 0;
  async function worker() {
    while (next < parts.length) {
      controller.signal.throwIfAborted();
      await run(parts[next++], controller.signal);
    }
  }
  try {
    await Promise.all(
      Array.from({ length: Math.min(parts.length, 6) }, worker),
    );
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
  }
}

async function retry(run, signal, delay, onRetry) {
  for (let attempt = 0; ; attempt++) {
    try {
      signal.throwIfAborted();
      const page = await run();
      signal.throwIfAborted();
      return page;
    } catch (error) {
      if (
        signal.aborted ||
        attempt === 2 ||
        globalThis.navigator?.onLine === false
      )
        throw error;
      onRetry();
      await delay(500 * 3 ** attempt);
    }
  }
}

// Only publish the map after every window reaches its last cursor.
export async function downloadCatalog(
  onProgress,
  { scope, signal, fetchPage = request, delay = pause, now = Date.now() } = {},
) {
  const byId = new Map();
  const query = catalogQuery(scope, now);
  const windows = scanWindows(query);
  await parallel(windows, signal, async (part, stop) => {
    const visited = new Set();
    while (true) {
      const page = await retry(
        async () => {
          const data = await fetchPage(part.toString(), stop);
          if (
            !Array.isArray(data.items) ||
            !(data.next === null || typeof data.next === "string")
          )
            throw Error("Invalid catalog response");
          return data;
        },
        stop,
        delay,
        () => onProgress(byId.size, true),
      );
      stop.throwIfAborted();
      for (const m of page.items) byId.set(m.id, m);
      onProgress(byId.size, false);
      if (!page.next) break;
      if (visited.has(page.next)) throw Error("Repeated catalog cursor");
      visited.add(page.next);
      part.set("cursor", page.next);
    }
  });
  if (!byId.size && query.size === 1) throw Error("No active markets returned");
  return byId;
}

// Use all filtered IDs, including collapsed outcomes and offscreen cards.
// Nothing is published until every batch has succeeded.
export async function refreshMatches(
  matches,
  { signal, fetchPage = request, delay = pause } = {},
) {
  const ids = [...new Set(matches.map((m) => m.id))];
  const batches = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  const updates = new Map();
  await parallel(batches, signal, async (batch, stop) => {
    const query = new URLSearchParams({ ids: batch.join(",") });
    const data = await retry(
      async () => {
        const page = await fetchPage(query.toString(), stop);
        if (!Array.isArray(page.items) || !Array.isArray(page.unavailable))
          throw Error("Invalid update");
        return page;
      },
      stop,
      delay,
      () => {},
    );
    const wanted = new Set(batch);
    for (const id of data.unavailable)
      if (wanted.has(id)) updates.set(id, null);
    for (const m of data.items) if (wanted.has(m.id)) updates.set(m.id, m);
  });
  return updates;
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
