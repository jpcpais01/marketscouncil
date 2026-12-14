import { normalize } from "./market.js";

// Vercel reads Gamma directly. The packaged app uses the Android HTTPS adapter.
export async function readMarkets(
  query,
  signal,
  base = "https://gamma-api.polymarket.com/",
) {
  if (query.has("catalog")) return readCatalogPage(query, signal, base);
  const page = Number(query.get("page") || 0);
  const ids = query.get("ids");
  const q = query.get("q")?.trim();
  if (
    (q && (q.length < 2 || q.length > 150 || ids)) ||
    !Number.isInteger(page) ||
    page < 0 ||
    page > 99 ||
    (ids && !/^\d{1,15}(,\d{1,15}){0,39}$/.test(ids))
  ) {
    return null;
  }
  const params = new URLSearchParams({
    active: "true",
    closed: "false",
    limit: "100",
    order: "volume24hr",
    ascending: "false",
    offset: String(page * 100),
  });
  if (ids) ids.split(",").forEach((id) => params.append("id", id));
  const search = new URLSearchParams({
    q: q || "",
    events_status: "active",
    limit_per_type: "50",
    page: String(page + 1),
    keep_closed_markets: "0",
    search_profiles: "false",
    search_tags: "false",
  });
  const result = await fetch(
    base +
      (q ? "public-search" : ids ? "markets" : "events") +
      "?" +
      (q ? search : params),
    { signal },
  );
  if (!result.ok) throw Error();
  const dataPage = await result.json();
  const rows = q
    ? (dataPage.events || []).filter(
        (event) => !event.closed && event.active !== false,
      )
    : dataPage;
  const data = ids
    ? rows.map((m) => normalize(m.events?.[0] || {}, m))
    : rows.flatMap((event) =>
        (event.markets || []).map((m) => normalize(event, m)),
      );
  const items = data.filter(Boolean);
  if (!q && !ids && !page && !items.length) throw Error();
  return {
    items,
    more:
      page < 99 &&
      (q
        ? Boolean(dataPage.pagination?.hasMore ?? rows.length === 50)
        : !ids && rows.length === 100),
  };
}

export async function readHistory(
  token,
  signal,
  base = "https://clob.polymarket.com/",
) {
  if (!/^\d{1,80}$/.test(token)) return null;
  const r = await fetch(
    base + "prices-history?interval=1d&fidelity=20&market=" + token,
    { signal },
  );
  if (!r.ok) throw Error();
  const { history } = await r.json();
  return history.map((h) => h.p * 100).filter(Number.isFinite);
}

// A cursor tracks a position in the full market list, independent of prices,
// filters, and the number of eligible markets on each page.
async function readCatalogPage(query, signal, base) {
  const cursor = query.get("cursor");
  if (cursor && cursor.length > 4096) return null;
  const params = new URLSearchParams({
    closed: "false",
    active: "true",
    include_tag: "true",
    limit: query.get("size") === "100" ? "100" : "500",
  });
  for (const key of ["end_date_min", "end_date_max"]) {
    if (!query.has(key)) continue;
    const value = query.get(key);
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value))
    )
      return null;
    params.set(key, value);
  }
  for (const key of ["liquidity_num_min", "liquidity_num_max"]) {
    if (!query.has(key)) continue;
    const value = Number(query.get(key));
    if (!Number.isFinite(value) || value < 0) return null;
    params.set(key, String(value));
  }
  params.append("version", "v1");
  params.append("version", "v2");
  if (cursor) params.set("after_cursor", cursor);
  const fetchPage = () => fetch(base + "markets/keyset?" + params, { signal });
  let response = await fetchPage();
  if (!cursor && [400, 422].includes(response.status)) {
    params.set("limit", "100");
    response = await fetchPage();
  }
  if (!response.ok) throw Error("Market page unavailable");
  const { markets, next_cursor: next } = await response.json();
  if (!Array.isArray(markets) || (next != null && typeof next !== "string"))
    throw Error("Invalid market page");
  const items = [];
  for (const market of markets) {
    if (!market || market.archived) continue;
    const item = normalize(market.events?.[0] || {}, market);
    if (item) items.push(item);
  }
  return { items, next: next || null, size: params.get("limit") };
}
