import test from "node:test";
import assert from "node:assert/strict";
import { refreshMatches } from "../src/discovery.js";
import { readMarkets } from "../src/feed.js";
import { selectMarkets, unfiltered } from "../src/market.js";
import { applyChanges } from "../src/snapshot.js";
import markets from "../api/markets.js";

const rows = Array.from({ length: 165 }, (_, i) => ({
  id: String(i + 1),
  probability: i < 160 ? 85 : 65,
  outcome: "Yes",
  eventKey: String(i % 5),
  title: "Test",
  volume: 100,
  spreadCents: 1,
}));
const filter = { ...unfiltered, min: 80, max: 95 };
const select = (items) => selectMarkets(items, filter, "24h volume");

test("160 matches refresh in two requests, including grouped and offscreen options", async () => {
  const calls = [];
  const shown = select(rows);
  const changes = await refreshMatches([...shown, shown[0]], {
    fetchPage: async (q) => {
      const ids = new URLSearchParams(q).get("ids").split(",");
      calls.push(ids);
      return {
        items: ids
          .filter((id) => id !== "1" && id !== "2")
          .map((id) => ({
            ...rows[Number(id) - 1],
            probability: id === "3" ? 50 : 12,
          })),
        unavailable: ids.includes("1") ? ["1"] : [],
      };
    },
  });
  assert.deepEqual(
    calls.map((c) => c.length),
    [100, 60],
  );
  assert.deepEqual(
    calls.flat(),
    shown.map((m) => m.id),
  );
  const result = applyChanges(rows, changes);
  assert.equal(result.length, 164);
  assert.equal(result[0], rows[1]); // omitted, retain until confirmed
  assert.equal(result.at(-1), rows.at(-1)); // outside filter
  assert.equal(select(result).length, 158);
  assert.equal(select(result).at(-1).outcome, "No");
  assert.equal(select(result).at(-1).probability, 88);
  assert.equal(rows[2].probability, 85);
});

test("a failed batch cannot produce a partial update", async () => {
  await assert.rejects(
    refreshMatches(rows, {
      delay: async () => {},
      fetchPage: async (q) => {
        if (q.startsWith("ids=101")) throw Error("network");
        return { items: rows.slice(0, 100), unavailable: [] };
      },
    }),
    /network/,
  );
  assert.equal((await refreshMatches([])).size, 0);
});

test("Android and web request both protocols and include tags and confirmed closures", async (t) => {
  const item = {
    id: 1,
    bestBid: 0.09,
    bestAsk: 0.11,
    slug: "event",
    question: "Question?",
    outcomes: ["Yes", "No"],
    outcomePrices: [0.1, 0.9],
    tags: [{ label: "Politics" }],
  };
  const mock = t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url, "https://appassets.androidplatform.net")
      .searchParams;
    assert.equal(params.get("closed"), "any");
    assert.equal(params.get("include_tag"), "true");
    assert.deepEqual(params.getAll("version"), ["v1", "v2"]);
    assert.equal(params.getAll("id").length, 100);
    return Response.json([
      item,
      { ...item, id: 2, closed: true },
      { ...item, id: 3, archived: true },
      { ...item, id: 4, outcomePrices: [] },
    ]);
  });
  const q = new URLSearchParams({
    ids: rows
      .slice(0, 100)
      .map((m) => m.id)
      .join(","),
  });
  const data = await readMarkets(q, undefined, "/data/");
  assert.deepEqual(data.unavailable, ["2", "3"]);
  assert.equal(data.items[0].category, "Politics");
  assert.equal(data.items[0].spreadCents, 2);
  const res = {
    setHeader(key, value) {
      this[key] = value;
    },
    end(body) {
      this.body = JSON.parse(body);
    },
  };
  await markets({ url: "/api/markets?" + q }, res);
  assert.equal(res["Cache-Control"], "no-store");
  assert.deepEqual(res.body, JSON.parse(JSON.stringify(data)));
  q.set("ids", q.get("ids") + ",101");
  assert.equal(await readMarkets(q), null);
  assert.equal(mock.mock.callCount(), 2);
});
