import { normalize } from "../src/market.js";

export default async function markets(req, res) {
  const query = new URL(req.url, "http://localhost").searchParams;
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
    res.statusCode = 400;
    return res.end();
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
  try {
    const result = await fetch(
      "https://gamma-api.polymarket.com/" +
        (q ? "public-search" : ids ? "markets" : "events") +
        "?" +
        (q ? search : params),
      { signal: AbortSignal.timeout(9000) },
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
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=45, stale-while-revalidate=90",
    );
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        items,
        more:
          page < 99 &&
          (q
            ? Boolean(dataPage.pagination?.hasMore ?? rows.length === 50)
            : !ids && rows.length === 100),
      }),
    );
  } catch {
    res.statusCode = 502;
    res.end("Polymarket data unavailable");
  }
}
