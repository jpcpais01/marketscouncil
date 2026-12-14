import test from "node:test";
import assert from "node:assert/strict";
import { downloadCatalog } from "../src/discovery.js";
import { readMarkets } from "../src/feed.js";
import { defaults, selectMarkets, day } from "../src/market.js";
import markets from "../api/markets.js";

const noWait = () => Promise.resolve();
const item = (id, probability = 60) => ({
  id: String(id),
  title: "Test " + id,
  category: "World",
  probability,
  outcome: "Yes",
  end: Date.now() + day,
  liquidity: 0,
  volume: 100,
});

test("finish every page before filtering, including empty pages and more than 100 cursors", async () => {
  const calls = [];
  const counts = [];
  const catalog = await downloadCatalog((n) => counts.push(n), {
    fetchPage: async (params) => {
      const query = new URLSearchParams(params);
      assert.equal(query.get("catalog"), "1");
      const page = calls.length;
      calls.push(query.get("cursor"));
      return {
        items:
          page === 8
            ? []
            : page === 113
              ? [item(113, 15), item(0)]
              : [item(page)],
        next: page === 113 ? null : "token+/=" + (page + 1),
      };
    },
  });
  assert.equal(calls.length, 114);
  assert.equal(calls[0], null);
  assert.equal(calls.at(-1), "token+/=113");
  assert.equal(catalog.size, 113);
  assert.equal(counts.at(-1), 113);
  const matches = selectMarkets([...catalog.values()], defaults, "24h volume");
  assert.deepEqual(
    matches.map((m) => [m.id, m.outcome]),
    [["113", "No"]],
  );
});

test("retry only a failed page and reject incomplete catalogs or looping cursors", async () => {
  let tries = 0;
  const fetchPage = async (q) => {
    if (!q.includes("cursor")) return { items: [item(1)], next: "next" };
    if (++tries < 3) throw Error("offline");
    return { items: [item(2)], next: null };
  };
  const full = await downloadCatalog(() => {}, { fetchPage, delay: noWait });
  assert.equal(full.size, 2);
  assert.equal(tries, 3);
  for (const bad of [
    () => ({ items: [item(1)], next: "same" }),
    () => ({ items: [item(1)] }),
    () => ({ items: [], next: null }),
    async (q) => {
      if (!q.includes("cursor")) return { items: [item(1)], next: "next" };
      throw Error("failed");
    },
  ])
    await assert.rejects(
      downloadCatalog(() => {}, { fetchPage: bad, delay: noWait }),
    );
});

test("Gamma keyset cursor and metadata survive Android and Vercel normalization", async (t) => {
  const raw = {
    id: "42",
    question: "Will the candidate win?",
    outcomes: '["Yes","No"]',
    outcomePrices: '["0.85","0.15"]',
    slug: "option",
    events: [{ id: "12", slug: "election", title: "Election winner" }],
    tags: [{ label: "Europe" }],
    groupItemTitle: "Candidate",
  };
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      markets: [
        raw,
        { ...raw, id: "43", closed: true },
        { ...raw, id: "44", archived: true },
        null,
      ],
      next_cursor: "B+C/==",
    }),
  );
  const q = new URLSearchParams({ catalog: "1", cursor: "A+B/==" });
  const result = await readMarkets(q, undefined, "/data/");
  assert.deepEqual(
    result.items.map((m) => [m.id, m.eventKey, m.tags, m.option]),
    [["42", "12", ["Europe"], "Candidate"]],
  );
  assert.equal(result.next, "B+C/==");
  assert.ok(
    mock.mock.calls[0].arguments[0].startsWith("/data/markets/keyset?"),
  );
  const res = {
    setHeader() {},
    end(s) {
      this.body = JSON.parse(s);
    },
  };
  await markets({ url: "/api/markets?" + q }, res);
  assert.deepEqual(res.body, JSON.parse(JSON.stringify(result)));
  const url = new URL(mock.mock.calls[1].arguments[0]);
  assert.equal(url.pathname, "/markets/keyset");
  assert.equal(url.searchParams.get("after_cursor"), "A+B/==");
  assert.equal(url.searchParams.get("closed"), "false");
  assert.deepEqual(url.searchParams.getAll("version"), ["v1", "v2"]);
  assert.ok(!url.searchParams.has("offset"));
});

test("smaller page limit sticks on subsequent requests when a large request is refused", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    calls.push(params.get("limit"));
    if (calls.length === 1) return new Response(null, { status: 422 });
    return Response.json({
      markets: [
        {
          id: calls.length,
          slug: "example",
          question: "Test?",
          outcomes: ["Yes", "No"],
          outcomePrices: [0.5, 0.5],
        },
      ],
      next_cursor: calls.length === 2 ? "abc" : undefined,
    });
  });
  const result = await downloadCatalog(() => {}, {
    fetchPage: (q) => readMarkets(new URLSearchParams(q)),
    delay: noWait,
  });
  assert.equal(result.size, 2);
  assert.deepEqual(calls, ["500", "100", "100"]);
});
