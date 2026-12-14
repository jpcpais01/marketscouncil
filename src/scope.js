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
