import { readHistory } from "../src/feed.js";

export default async function history(req, res) {
  const token = new URL(req.url, "http://localhost").searchParams.get("token");
  try {
    const data = await readHistory(token, AbortSignal.timeout(6500));
    if (!data) {
      res.statusCode = 400;
      return res.end();
    }
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=300",
    );
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(data));
  } catch {
    res.statusCode = 502;
    res.end();
  }
}
