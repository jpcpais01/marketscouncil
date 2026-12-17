import { day } from "./market.js";

// Store relative bounds so opening a shorter window can reuse a wider download.
// No date filter includes pending and undated markets, unlike "from today".
export function catalogScope({ from, to, low, high }) {
  return {
    from: from || to ? Number(from) : null,
    to: to ? Number(to) : null,
    low: Number(low) || 0,
    high: high ? Number(high) : null,
  };
}

export function coversScope(loaded, wanted) {
  return (
    !!loaded &&
    (loaded.from ?? -Infinity) <= (wanted.from ?? -Infinity) &&
    (loaded.to ?? Infinity) >= (wanted.to ?? Infinity) &&
    loaded.low <= wanted.low &&
    (loaded.high ?? Infinity) >= (wanted.high ?? Infinity)
  );
}

// Freeze bounds for all cursors. Round outward so API caching and a moving
// clock cannot cut off the edges of the requested window between refreshes.
export function catalogQuery(scope, now = Date.now()) {
  const params = new URLSearchParams({ catalog: "1" });
  if (!scope) return params;
  const step = 10 * 60 * 1000;
  if (scope.from != null)
    params.set(
      "end_date_min",
      new Date(
        Math.floor((now + scope.from * day) / step) * step,
      ).toISOString(),
    );
  if (scope.to != null)
    params.set(
      "end_date_max",
      new Date(
        (Math.ceil((now + scope.to * day) / step) + 1) * step,
      ).toISOString(),
    );
  if (scope.low > 0) params.set("liquidity_num_min", String(scope.low));
  if (scope.high != null) params.set("liquidity_num_max", String(scope.high));
  return params;
}

// A cursor can only advance one page at a time. Split a bounded window
// into independent walks, with shorter intervals near today where hourly
// markets cluster. Share the endpoints and deduplicate by market ID.
// An unrestricted search stays intact to include markets with no end date.
export function scanWindows(query) {
  const start = Date.parse(query.get("end_date_min"));
  const end = Date.parse(query.get("end_date_max"));
  if (!Number.isFinite(start) || !Number.isFinite(end)) return [query];
  const count = Math.min(18, Math.ceil((end - start) / 3600000));
  if (count < 2) return [query];
  const boundary = (i) =>
    new Date(start + Math.floor((end - start) * (i / count) ** 2));
  return Array.from({ length: count }, (_, i) => {
    const part = new URLSearchParams(query);
    part.set("end_date_min", boundary(i).toISOString());
    part.set("end_date_max", boundary(i + 1).toISOString());
    return part;
  });
}
