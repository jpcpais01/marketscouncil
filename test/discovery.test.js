import test from "node:test";
import assert from "node:assert/strict";
import {
  normalize,
  unfiltered,
  selectMarkets,
  groupMarkets,
} from "../src/market.js";
import { mergeMarkets } from "../src/discovery.js";
import markets from "../api/markets.js";

const market = (id, question, yes, extra = {}) => ({
  id,
  slug: "choice-" + id,
  question,
  volume24hr: 1000 - id,
  liquidityNum: 500,
  outcomes: ["Yes", "No"],
  outcomePrices: [yes, 1 - yes],
  clobTokenIds: ["100" + id, "200" + id],
  ...extra,
});
const event = {
  id: "100",
  slug: "iran-airspace",
  title: "Iran full airspace closure by...?",
  tags: [{ label: "World" }],
  markets: [
    market(1, "Iran full airspace closure by December 15, 2026?", 0.225),
    market(2, "Iran full airspace closure by December 31?", 0.24),
  ],
};
const rows = event.markets.map((m) => normalize(event, m));
const select = (items, extra = {}) =>
  selectMarkets(items, { ...unfiltered, ...extra }, "24h volume");

test("deadline options stay together, even across separate single-market events", () => {
  for (const data of [rows, rows.map((m) => ({ ...m, eventKey: m.id }))]) {
    const groups = groupMarkets(select(data));
    assert.equal(groups.length, 1);
    assert.equal(groups[0].title, "Iran full airspace closure");
    assert.deepEqual(groups[0].labels, [
      "By December 15, 2026",
      "By December 31",
    ]);
    assert.deepEqual(
      groups[0].rows.map((m) => [m.outcome, m.probability, m.token]),
      [
        ["No", 77.5, "2001"],
        ["No", 76, "2002"],
      ],
    );
    assert.notEqual(groups[0].rows[0].url, groups[0].rows[1].url);
  }
  assert.equal(groupMarkets(select(rows, { min: 77 }))[0].rows.length, 1);
  assert.equal(
    groupMarkets([
      ...rows,
      {
        ...rows[0],
        id: "4",
        eventKey: "four",
        title: "Separate question by December 15?",
      },
    ]).length,
    2,
  );
});
test("parent titles, outcome labels and tags remain searchable", () => {
  const poll = {
    id: 58,
    slug: "awards",
    title: "Award winners",
    tags: [{ label: "Films" }],
  };
  const options = ["Alice", "Bob"].map((name, i) =>
    normalize(
      poll,
      market(i + 1, "Will " + name + " win?", 0.1, { groupItemTitle: name }),
    ),
  );
  assert.deepEqual(groupMarkets(select(options))[0].labels, ["Alice", "Bob"]);
  assert.equal(select(options, { query: "Films Award bob" })[0].id, "2");
  assert.equal(select(options, { muted: "alice, Other word" }).length, 1);
  assert.equal(select(options, { muted: "films" }).length, 0);
  assert.equal(select(rows, { muted: "AI" }).length, 2);
});
test("specific formats override broad categories without hiding unrelated markets", () => {
  const culture = { slug: "movies", tags: [{ label: "Culture" }] };
  const film = normalize(culture, market(1, "Will a sequel win?", 0.2));
  for (const title of [
    "Elon Musk tweets this week",
    "Elon Musk # posts December 1 - 8?",
    "How many posts will the president make?",
    "How many posts on X?",
    "Trump Truth Social posts",
  ]) {
    const tweet = normalize(
      { ...culture, title },
      market(2, "100 to 200?", 0.8),
    );
    assert.equal(tweet.category, "Tweets");
    assert.deepEqual(
      select([tweet, film], { hiddenThemes: ["Tweets"] }).map((m) => m.id),
      ["1"],
    );
    assert.deepEqual(
      select([tweet, film], { hiddenThemes: ["Culture"] }).map((m) => m.id),
      ["2"],
    );
  }
  for (const [question, theme] of [
    ["What will the president say?", "Mentions"],
    ["Bitcoin Up or Down", "Up or down"],
    ["Highest temperature in Lisbon?", "Weather"],
    ["CS2: finals", "Esports"],
    ["US election winner?", "Elections"],
    ["S&P 500 above 6000?", "Stocks"],
  ]) {
    assert.equal(
      normalize(culture, market(10, question, 0.61)).category,
      theme,
    );
  }
});
test("explicit side overrides the default preference and still respects the range", () => {
  assert.deepEqual(
    select(rows, { side: "Yes" }).map((m) => m.outcome),
    ["Yes", "Yes"],
  );
  assert.equal(select(rows, { side: "Yes", min: 75 }).length, 0);
  assert.equal(select(rows, { side: "No", min: 75 }).length, 2);
});
test("public search pages are one-based, exclude closed results and merge by market ID", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      events: [event, { ...event, closed: true }],
      pagination: { hasMore: true },
    }),
  );
  const res = {
    setHeader() {},
    end(data) {
      this.body = JSON.parse(data);
    },
  };
  await markets({ url: "/api/markets?q=iran%20airspace&page=1" }, res);
  const url = new URL(mock.mock.calls[0].arguments[0]);
  assert.equal(url.pathname, "/public-search");
  assert.equal(url.searchParams.get("q"), "iran airspace");
  assert.equal(url.searchParams.get("page"), "2");
  assert.equal(res.body.items.length, 2);
  assert.equal(res.body.more, true);
  assert.equal(mergeMarkets(rows, res.body.items).length, 2);
});

test("the packaged app routes market data and price history through its local Android adapter", async (t) => {
  const { readMarkets, readHistory } = await import("../src/feed.js");
  const calls = [];
  const ctrl = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.signal, ctrl.signal);
    const path = new URL(url, "https://appassets.androidplatform.net").pathname;
    calls.push(path);
    if (path === "/data/prices-history")
      return Response.json({ history: [{ p: 0.78 }] });
    if (path === "/data/public-search")
      return Response.json({ events: [event] });
    if (path === "/data/markets")
      return Response.json(
        event.markets.map((m) => ({ ...m, events: [event] })),
      );
    return Response.json([event]);
  });
  for (const q of ["page=0", "q=airspace", "ids=1,2"]) {
    const page = await readMarkets(
      new URLSearchParams(q),
      ctrl.signal,
      "/data/",
    );
    assert.deepEqual(page.items, rows);
  }
  assert.deepEqual(await readHistory("123", ctrl.signal, "/data/"), [78]);
  assert.deepEqual(calls, [
    "/data/events",
    "/data/public-search",
    "/data/markets",
    "/data/prices-history",
  ]);
});
