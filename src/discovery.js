import { useEffect, useState } from "react";

export async function request(query, signal) {
  const r = await fetch("/api/markets?" + query, {
    signal: signal || AbortSignal.timeout(13000),
  });
  if (!r.ok) throw Error();
  return r.json();
}

// Local results stay usable while Gamma searches beyond the loaded event pages.
export function useDiscovery(query, enabled, version) {
  const term = enabled ? query.trim() : "";
  const [results, setResults] = useState(null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage(0);
    setResults(null);
  }, [term, version]);
  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    let timeout;
    const timer = setTimeout(
      async () => {
        setResults((old) => ({
          term,
          loading: true,
          items: old?.term === term ? old.items : [],
        }));
        timeout = setTimeout(() => controller.abort(), 13000);
        try {
          const data = await request(
            new URLSearchParams({ q: term, page }),
            controller.signal,
          );
          if (!cancelled)
            setResults((old) => ({
              term,
              items: page ? [...(old?.items || []), ...data.items] : data.items,
              more: data.more,
            }));
        } catch {
          if (!cancelled)
            setResults((old) => ({ ...old, loading: false, failed: true }));
        } finally {
          clearTimeout(timeout);
        }
      },
      page ? 0 : 400,
    );
    let cancelled = false;
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [term, page, version]);
  if (term.length < 2) return null;
  return {
    ...(results?.term === term ? results : { items: [], loading: true }),
    paginated: page > 0,
    next: () => setPage((n) => n + 1),
  };
}

export function mergeMarkets(primary, extra) {
  if (!extra?.length) return primary;
  const byId = new Map(primary.map((m) => [m.id, m]));
  for (const item of extra) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()];
}
