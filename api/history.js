export default async function history(req, res) {
  const token = new URL(req.url, "http://localhost").searchParams.get("token");
  if (!/^\d{1,80}$/.test(token)) {
    res.statusCode = 400;
    return res.end();
  }
  try {
    const r = await fetch(
      "https://clob.polymarket.com/prices-history?interval=1d&fidelity=20&market=" +
        token,
      { signal: AbortSignal.timeout(6500) },
    );
    if (!r.ok) throw Error();
    const { history } = await r.json();
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=300",
    );
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(history.map((h) => h.p * 100).filter(Number.isFinite)),
    );
  } catch {
    res.statusCode = 502;
    res.end();
  }
}
