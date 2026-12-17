import test from "node:test";
import assert from "node:assert/strict";
import {
  catalogQuery,
  catalogScope,
  coversScope,
  scanWindows,
} from "../src/scope.js";
import { day, defaults, unfiltered } from "../src/market.js";
import { downloadCatalog } from "../src/discovery.js";
import { readMarkets } from "../src/feed.js";
import markets from "../api/markets.js";

const scope = (fields = {}) => catalogScope({ ...defaults, ...fields });
test("default request covers the next 30 days without adding an arbitrary liquidity cutoff", () => {
  const now = Date.UTC(2026, 11, 14, 9, 15);
  const query = catalogQuery(scope(), now);
  const from = Date.parse(query.get("end_date_min"));
  const to = Date.parse(query.get("end_date_max"));
  assert.ok(from <= now && from > now - 0.01 * day);
  assert.ok(to >= now + 30 * day && to < now + 30.02 * day);
  assert.equal(query.has("liquidity_num_min"), false);
  assert.equal(query.has("liquidity_num_max"), false);
  assert.equal(
    catalogQuery(catalogScope(unfiltered), now).toString(),
    "catalog=1",
  );
});

test("narrow filters reuse a completed range but wider filters require new results", () => {
  const full = catalogScope(unfiltered);
  assert.ok(coversScope(full, scope()));
  assert.ok(coversScope(scope(), scope({ to: 7, low: 5000, high: 10000 })));
  assert.ok(
    coversScope(scope(), scope({ max: 99, side: "No", hiddenThemes: [] })),
  );
  assert.ok(!coversScope(scope(), scope({ to: 90 })));
  assert.ok(!coversScope(scope(), full));
  assert.ok(!coversScope(scope({ low: 500 }), scope()));
  assert.ok(!coversScope(scope({ high: 500 }), scope()));
  assert.ok(!coversScope(scope({ from: 2 }), scope({ from: 1 })));
  assert.ok(!coversScope(scope({ to: "", from: "0" }), full));
});

test("both Vercel and the APK pass the same date and liquidity bounds on every cursor", async (t) => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(new URL(url, "https://appassets.androidplatform.net"));
    return Response.json({
      markets: [],
      next_cursor: urls.length === 1 ? "test token" : null,
    });
  });
  const result = await downloadCatalog(() => {}, {
    scope: scope({ low: "2500", high: "10000", from: 1, to: 7 }),
    fetchPage: async (q) => {
      if (!urls.length)
        return readMarkets(new URLSearchParams(q), undefined, "/data/");
      const res = {
        setHeader() {},
        end(s) {
          this.body = JSON.parse(s);
        },
      };
      await markets({ url: "/api/markets?" + q }, res);
      return res.body;
    },
  });
  assert.equal(result.size, 0);
  const first = urls[0];
  const second = urls.find((u) => u.searchParams.has("after_cursor"));
  assert.equal(urls.length, 19);
  for (const url of urls) {
    assert.equal(url.searchParams.get("liquidity_num_min"), "2500");
    assert.equal(url.searchParams.get("liquidity_num_max"), "10000");
  }
  assert.equal(first.pathname, "/data/markets/keyset");
  assert.equal(second.host, "gamma-api.polymarket.com");
  assert.equal(second.searchParams.get("after_cursor"), "test token");
  for (const key of [
    "end_date_min",
    "end_date_max",
    "liquidity_num_min",
    "liquidity_num_max",
  ]) {
    assert.ok(first.searchParams.has(key));
    assert.equal(first.searchParams.get(key), second.searchParams.get(key));
  }
});

test("a superseded download cannot publish results or follow another cursor", async () => {
  const ctrl = new AbortController();
  let calls = 0;
  await assert.rejects(
    downloadCatalog(() => assert.fail("old results"), {
      scope: scope(),
      signal: ctrl.signal,
      fetchPage: async () => {
        calls++;
        ctrl.abort();
        return { items: [{ id: "old" }], next: "next" };
      },
    }),
    { name: "AbortError" },
  );
  assert.equal(calls, 1);
});

test("malformed remote bounds are refused before calling Gamma", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", () =>
    assert.fail("no request expected"),
  );
  for (const value of [
    "end_date_min=bad",
    "liquidity_num_max=-15",
    "liquidity_num_min=Infinity",
  ]) {
    const res = { end() {} };
    await markets({ url: "/api/markets?catalog=1&" + value }, res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(mock.mock.callCount(), 0);
});

test("parallel scan covers every instant, including boundaries, without limiting pages", async () => {
  const now = Date.UTC(2026, 11, 14);
  const query = catalogQuery(scope(), now);
  const parts = scanWindows(query);
  assert.equal(parts[0].get("end_date_min"), query.get("end_date_min"));
  assert.equal(parts.at(-1).get("end_date_max"), query.get("end_date_max"));
  for (let i = 1; i < parts.length; i++) {
    assert.equal(
      parts[i - 1].get("end_date_max"),
      parts[i].get("end_date_min"),
    );
  }
  assert.equal(scanWindows(catalogQuery(catalogScope(unfiltered))).length, 1);
  let running = 0,
    peak = 0;
  const results = await downloadCatalog(() => {}, {
    scope: scope(),
    now,
    fetchPage: async (q) => {
      const params = new URLSearchParams(q);
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setImmediate(resolve));
      running--;
      if (!params.has("cursor")) return { items: [], next: "shared-token" };
      return {
        items: [
          { id: params.get("end_date_min") },
          { id: params.get("end_date_max") },
        ],
        next: null,
      };
    },
  });
  assert.equal(results.size, parts.length + 1);
  assert.ok(peak > 1 && peak <= 6);
});

test("a single failed date window rejects the scan and stops other workers", async () => {
  const signals = [];
  await assert.rejects(
    downloadCatalog(() => {}, {
      scope: scope(),
      delay: async () => {},
      fetchPage: async (q, signal) => {
        signals.push(signal);
        if (signals.length === 1 || signals.length > 6) throw Error("failed");
        await new Promise((resolve) =>
          signal.addEventListener("abort", resolve),
        );
        return { items: [], next: null };
      },
    }),
    /failed/,
  );
  assert.ok(signals.every((signal) => signal.aborted));
});
