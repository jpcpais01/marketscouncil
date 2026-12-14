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

export async function request(query, signal = AbortSignal.timeout(22000)) {
  if (import.meta.env.MODE === "android")
    return readMarkets(new URLSearchParams(query), signal, "/data/");
  const r = await fetch("/api/markets?" + query, {
    signal,
  });
  if (!r.ok) throw Error();
  return r.json();
}

// Only publish the map after the last cursor. A transient failure never
// replaces a complete snapshot with a prefix of the catalog.
export async function downloadCatalog(
  onProgress,
  fetchPage = request,
  delay = pause,
) {
  const byId = new Map();
  const visited = new Set();
  const query = new URLSearchParams({ catalog: "1" });
  while (true) {
    let page;
    for (let attempt = 0; ; attempt++) {
      try {
        page = await fetchPage(query.toString());
        if (
          !Array.isArray(page.items) ||
          !(page.next === null || typeof page.next === "string")
        )
          throw Error("Invalid catalog response");
        break;
      } catch (error) {
        if (attempt === 2 || globalThis.navigator?.onLine === false)
          throw error;
        onProgress(byId.size, true);
        await delay(500 * 3 ** attempt);
      }
    }
    for (const m of page.items) byId.set(m.id, m);
    onProgress(byId.size, false);
    if (!page.next) break;
    if (visited.has(page.next)) throw Error("Repeated catalog cursor");
    visited.add(page.next);
    query.set("cursor", page.next);
    if (page.size === "100") query.set("size", "100");
  }
  if (!byId.size) throw Error("No active markets returned");
  return byId;
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
