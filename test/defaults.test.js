import test from "node:test";
import assert from "node:assert/strict";
import {
  presetForDevice,
  defaults,
  unfiltered,
  selectMarkets,
  day,
  sameFilters,
} from "../src/market.js";

test("the starting filters accept either side at 80–95% within 30 days, regardless of liquidity", () => {
  assert.equal(defaults.maxSpread, 2);
  const now = Date.UTC(2026, 11, 14);
  const market = (probability, days, liquidity, category = "World") => ({
    outcome: "Yes",
    probability,
    category,
    liquidity,
    spreadCents: 2,
    end: now + days * day,
  });
  const items = [
    market(80, 30, 0),
    market(5, 1, 200000000),
    { ...market(85, 5, 9000000), spreadCents: 2.1 },
    market(79, 10, 5000),
    market(4, 5, 6000),
    market(90, 30.001, 8000),
    market(85, -1, 1000),
    ...defaults.hiddenThemes.map((theme) => market(83, 10, 900, theme)),
  ];
  assert.deepEqual(
    selectMarkets(items, defaults, "Lowest probability", now).map((m) => [
      m.outcome,
      m.probability,
    ]),
    [
      ["Yes", 80],
      ["No", 95],
    ],
  );
  assert.equal(
    selectMarkets(items, unfiltered, "Lowest probability", now).length,
    items.length,
  );
});

test("clearing the filters and restoring the preset are distinct actions", () => {
  assert.equal(sameFilters(defaults, unfiltered), false);
  assert.equal(
    sameFilters(defaults, {
      ...defaults,
      hiddenThemes: [...defaults.hiddenThemes].reverse(),
    }),
    true,
  );
  assert.equal(sameFilters(defaults, { ...defaults, to: 7 }), false);
  assert.equal(sameFilters(defaults, { ...defaults, query: "test" }), false);
});

test("only additional hidden themes and muted phrases carry over from earlier preferences", () => {
  assert.deepEqual(presetForDevice(), defaults);
  assert.deepEqual(defaults.hiddenThemes, [
    "Sports",
    "Crypto",
    "Tweets",
    "Weather",
  ]);
  const previous = {
    ...unfiltered,
    hiddenThemes: ["World", "Mentions", "Esports", "Stocks"],
    muted: "tennis",
    low: 10000,
  };
  assert.deepEqual(presetForDevice(previous), {
    ...defaults,
    hiddenThemes: [...defaults.hiddenThemes, "Mentions", "Esports", "Stocks"],
    muted: "tennis",
  });
});
