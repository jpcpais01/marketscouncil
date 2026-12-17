import { test } from "node:test";
import assert from "node:assert/strict";
import { day, normalize, selectMarkets, unfiltered } from "../src/market.js";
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
  bestBid: 0.64,
  bestAsk: 0.65,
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
  const second = { ...m, probability: 70, spreadCents: 2, volume: 18001 };
  const filter = {
    ...unfiltered,
    min: 65,
    max: 70,
    maxSpread: 2,
    from: 1,
    to: 2,
    hiddenThemes: ["Politics"],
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
  for (const field of [{ max: 65 }, { maxSpread: 1 }])
    assert.deepEqual(select(field), [m]);
  for (const field of [{ min: 70 }, { vol: 18001 }])
    assert.deepEqual(select(field), [second]);
  for (const field of [
    { from: 3 },
    { to: 1 },
    { hiddenThemes: ["Crypto"] },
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

test("80–95% includes the endpoints and matches either side, once per market", () => {
  const markets = [15, 79, 80, 85, 95, 96].map((yes) =>
    normalize(event, {
      ...raw,
      id: yes,
      outcomes: ["No", "Yes"],
      outcomePrices: [(100 - yes) / 100, yes / 100],
    }),
  );
  const shown = selectMarkets(
    markets,
    { ...unfiltered, min: 80, max: 95 },
    "Lowest probability",
  );
  assert.deepEqual(
    shown.map((m) => [m.outcome, m.probability]),
    [
      ["Yes", 80],
      ["No", 85],
      ["Yes", 85],
      ["Yes", 95],
    ],
  );
});

test("theme checks hide multiple categories independently and can show all", () => {
  const weather = normalize(
    { tags: [{ label: "Weather" }, { label: "Science" }] },
    { ...raw, id: 321, question: "Will it rain?" },
  );
  const science = normalize(
    { tags: [{ label: "Science" }] },
    { ...raw, id: 322, question: "Will humans return to the Moon?" },
  );
  assert.equal(weather.category, "Weather");
  assert.equal(science.category, "Science");
  const items = [m, weather, science];
  const visible = (filters = unfiltered) =>
    selectMarkets(items, filters, "24h volume");
  assert.deepEqual(visible(), items);
  assert.deepEqual(
    visible({ ...unfiltered, hiddenThemes: ["Weather", "Crypto"] }),
    [science],
  );
  assert.deepEqual(visible({ ...unfiltered, hiddenThemes: ["Crypto"] }), [
    weather,
    science,
  ]);
  assert.deepEqual(visible(), items);
});

test("the selected side drives token, daily movement, sorting and direction", () => {
  const no = normalize(event, { ...raw, outcomePrices: [0.15, 0.85] });
  const select = (extra) =>
    selectMarkets([no, m], { ...unfiltered, ...extra }, "Highest probability");
  const result = select({});
  assert.deepEqual(
    result.map((r) => [r.outcome, r.token, r.delta]),
    [
      ["No", "998", -3],
      ["Yes", "999", 3],
    ],
  );
  assert.deepEqual(select({ min: 80, max: 95, direction: "Up" }), []);
  assert.equal(
    select({ min: 80, max: 95, direction: "Down" })[0].outcome,
    "No",
  );
  assert.deepEqual(select({ min: 10, max: 20 }), [no]);
  assert.equal(no.outcome, "Yes");
  assert.equal(no.token, "999");
});
test("named outcomes, ties, legacy stars and flipped sample charts", () => {
  const choose = (market) =>
    selectMarkets([market], unfiltered, "24h volume")[0];
  const named = normalize(event, {
    ...raw,
    outcomes: ["A", "B"],
    outcomePrices: [0.07, 0.93],
  });
  assert.equal(choose(named).outcome, "B");
  assert.equal(
    choose(normalize(event, { ...raw, outcomePrices: [0.5, 0.5] })).outcome,
    "Yes",
  );
  const old = choose({
    ...m,
    other: undefined,
    probability: 15,
    delta: null,
    chart: [20, 15],
  });
  assert.equal(old.outcome, "No");
  assert.equal(old.probability, 85);
  assert.equal(old.delta, null);
  assert.equal(old.token, undefined);
  assert.deepEqual(old.chart, [80, 85]);
});

test("max spread uses both book quotes in cents and includes the exact limit on either outcome", () => {
  const market = (id, yes, bid, ask) =>
    normalize(event, {
      ...raw,
      id,
      outcomePrices: [yes, 1 - yes],
      bestBid: bid,
      bestAsk: ask,
      spread: 0.001,
    });
  const items = [
    market(1, 0.84, "0.83", "0.85"),
    market(2, 0.15, 0.14, 0.16),
    market(3, 0.84, 0.83, 0.851),
    market(4, 0.15, 0.149, 0.15),
    market(5, 0.85, 0.85, 0.85),
  ];
  assert.deepEqual(
    items.map((m) => m.spreadCents),
    [2, 2, 2.1, 0.1, 0],
  );
  const select = (maxSpread) =>
    selectMarkets(
      items,
      {
        ...unfiltered,
        min: 80,
        max: 95,
        maxSpread,
      },
      "Tightest spread",
    );
  assert.deepEqual(
    select(2).map((m) => [m.id, m.outcome]),
    [
      ["5", "Yes"],
      ["4", "No"],
      ["1", "Yes"],
      ["2", "No"],
    ],
  );
  assert.equal(select(0).length, 1);
  assert.equal(select(0.1).length, 2);
  assert.equal(select("").length, items.length);
});

test("one-sided and invalid books never qualify for a capped spread", () => {
  for (const [bestBid, bestAsk] of [
    [undefined, 0.001],
    [0.999, undefined],
    [0, 0.01],
    [0.99, 1],
    [0.9, 0.89],
    ["invalid", 0.85],
    [null, null],
  ]) {
    const row = normalize(event, { ...raw, spread: 0.001, bestBid, bestAsk });
    assert.equal(row.spreadCents, null);
    assert.deepEqual(
      selectMarkets([row], { ...unfiltered, maxSpread: 2 }, "24h volume"),
      [],
    );
    assert.deepEqual(selectMarkets([row, m], unfiltered, "Tightest spread"), [
      m,
      row,
    ]);
  }
});
