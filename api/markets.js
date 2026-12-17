import { readMarkets } from "../src/feed.js";

export default async function markets(req, res) {
  const query = new URL(req.url, "http://localhost").searchParams;
  try {
    const data = await readMarkets(query, AbortSignal.timeout(9000));
    if (!data) {
      res.statusCode = 400;
      return res.end();
    }
    res.setHeader(
      "Cache-Control",
      query.has("ids") || query.has("catalog")
        ? "no-store"
        : "public, s-maxage=45, stale-while-revalidate=90",
    );
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(data));
  } catch {
    res.statusCode = 502;
    res.end("Polymarket data unavailable");
  }
}
