import { test } from "node:test";
import assert from "node:assert/strict";
import { day, normalize, selectMarkets, defaults } from "../src/market.js";
import markets from "../api/markets.js";
import history from "../api/history.js";

const raw = {
  id: 123,
  slug: "a",
  question: "Will Bitcoin rise?",
  oneDayPriceChange: 0.03,
  outcomes: '["Yes","No"]',
  outcomePrices: '["0.65","0.35"]',
  clobTokenIds: '["999","998"]',
  volume24hr: 18000,
  liquidityNum: 12000,
  endDate: "2027-01-03T00:00:00Z",
};
const event = {
  slug: "test",
  tags: [{ label: "Crypto" }],
  markets: [raw, { ...raw, closed: true, id: 124 }],
};
const m = normalize(event, raw);

test("maps prices, event links, token IDs, dates and category", () => {
  assert.equal(m.probability, 65);
  assert.equal(m.delta, 3);
  assert.equal(m.category, "Crypto");
  assert.equal(m.token, "999");
  assert.equal(m.end, Date.UTC(2027, 0, 3));
  assert.equal(m.url, "https://polymarket.com/event/test/a");
});
test("keeps outcome, trend and token aligned for reversed and non-Yes markets", () => {
  const reversed = normalize(event, { ...raw, outcomes: ["No", "Yes"] });
  assert.equal(reversed.probability, 35);
  assert.equal(reversed.token, "998");
  assert.equal(reversed.delta, -3);
  assert.equal(
    normalize(event, { ...raw, outcomes: ["Arsenal", "Chelsea"] }).outcome,
    "Arsenal",
  );
});
test("skips inactive and malformed data instead of reporting fake prices", () => {
  for (const bad of [
    { closed: true },
    { active: false },
    { acceptingOrders: false },
    { outcomePrices: "oops" },
    { outcomePrices: [null] },
    { outcomePrices: ["1.4"] },
  ]) {
    assert.equal(normalize(event, { ...raw, ...bad }), null);
  }
});
test("combines inclusive ranges, theme, words, movement, volume and sorting", () => {
  const second = { ...m, probability: 70, liquidity: 12001, volume: 18001 };
  const filter = {
    ...defaults,
    min: 65,
    max: 70,
    low: "12000",
    high: "12001",
    from: 1,
    to: 2,
    theme: "Crypto",
    query: "BIT rise",
    vol: 18000,
    direction: "Up",
  };
  const select = (extra) =>
    selectMarkets(
      [m, second],
      { ...filter, ...extra },
      "24h volume",
      m.end - 2 * day,
    );
  assert.deepEqual(select({}), [second, m]);
  for (const field of [{ max: 65 }, { high: 12000 }])
    assert.deepEqual(select(field), [m]);
  for (const field of [{ min: 70 }, { low: 12001 }, { vol: 18001 }])
    assert.deepEqual(select(field), [second]);
  for (const field of [
    { from: 3 },
    { to: 1 },
    { theme: "Politics" },
    { direction: "Down" },
    { query: "ETH" },
  ])
    assert.deepEqual(select(field), []);
});
function response() {
  return {
    statusCode: 200,
    setHeader() {},
    end(data) {
      this.body = data;
    },
  };
}
test("Gamma adapter paginates events, refreshes saved IDs and handles errors", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json([event]),
  );
  let res = response();
  await markets({ url: "/api/markets?page=2" }, res);
  assert.equal(
    new URL(mock.mock.calls[0].arguments[0]).searchParams.get("offset"),
    "200",
  );
  assert.deepEqual(JSON.parse(res.body).items, [JSON.parse(JSON.stringify(m))]);
  mock.mock.mockImplementation(async () =>
    Response.json([{ ...raw, events: [event] }]),
  );
  await markets({ url: "/api/markets?ids=123" }, res);
  assert.equal(JSON.parse(res.body).items[0].id, "123");
  mock.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await markets({ url: "/api/markets" }, res);
  assert.equal(res.statusCode, 502);
});
test("history adapter converts prices to percentages and rejects invalid requests", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ history: [{ p: 0.5 }, { p: 0.65 }] }),
  );
  const res = response();
  await history({ url: "/api/history?token=999" }, res);
  assert.deepEqual(JSON.parse(res.body), [50, 65]);
  for (const [handler, url] of [
    [history, "?token=invalid"],
    [markets, "?ids=bad"],
    [markets, "?page=100"],
  ]) {
    const rejected = response();
    await handler({ url }, rejected);
    assert.equal(rejected.statusCode, 400);
  }
  assert.equal(mock.mock.callCount(), 1);
});
