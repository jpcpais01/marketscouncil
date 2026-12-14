export const day = 86400000;
export const themes = [
  "Politics",
  "Sports",
  "Crypto",
  "Economy",
  "Tech",
  "Culture",
  "World",
  "Weather",
  "Science",
  "Other",
];
const groups = [
  [
    "Weather",
    /\b(weather|temperatures?|rainfall|snowfall|hurricanes?|tornadoes|tornado|typhoons?|precipitation|hottest|coldest|heatwave)\b/i,
  ],
  ["Crypto", /crypto|bitcoin|ethereum|solana|blockchain|altcoin|\bbtc\b/i],
  [
    "Sports",
    /sports|soccer|basketball|nfl|nba|mlb|nhl|fifa|tennis|f1\b|champions league|premier league|esports/i,
  ],
  [
    "Tech",
    /tech|artificial intelligence|\bai\b|openai|spacex|gpt|apple|tesla|nvidia/i,
  ],
  [
    "Economy",
    /econom|finance|fed rate|interest rate|stocks|inflation|gdp|recession|commodities|s&p/i,
  ],
  ["Science", /science|climate|space|health/i],
  ["Culture", /culture|entertainment|movies|music|oscars|celebr/i],
  [
    "World",
    /geopolitic|world|global|international|middle east|foreign policy|war\b/i,
  ],
  [
    "Politics",
    /politic|election|president|trump|senate|congress|democrat|republican/i,
  ],
];
function category(event, market) {
  const tags = (event.tags || []).map((t) => t.label).join(" ");
  for (const text of [
    tags,
    event.category,
    market.category,
    event.title,
    market.question,
  ]) {
    const group = text && groups.find(([, re]) => re.test(text));
    if (group) return group[0];
  }
  return "Other";
}
function array(input) {
  try {
    const a = typeof input === "string" ? JSON.parse(input) : input;
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
export function normalize(event, m) {
  const outcomes = array(m.outcomes);
  const index = Math.max(
    outcomes.findIndex((o) => /^yes$/i.test(o)),
    0,
  );
  const prices = array(m.outcomePrices);
  const tokens = array(m.clobTokenIds);
  const value = prices[index];
  const otherIndex = 1 - index;
  const slug = event.slug || m.slug;
  if (
    !m.id ||
    outcomes.some(
      (outcome) => typeof outcome !== "string" || !outcome.trim(),
    ) ||
    !slug ||
    !m.question ||
    outcomes.length !== 2 ||
    value == null ||
    !(value >= 0 && value <= 1) ||
    m.closed ||
    m.active === false ||
    m.acceptingOrders === false
  )
    return null;
  return {
    id: String(m.id),
    title: m.question,
    category: category(event, m),
    outcome: outcomes[index],
    probability: Number(value) * 100,
    delta:
      m.oneDayPriceChange == null
        ? null
        : Number(m.oneDayPriceChange) * 100 * (index === 0 ? 1 : -1),
    liquidity: Number(m.liquidityNum ?? m.liquidity) || 0,
    volume: Number(m.volume24hr) || 0,
    end: Date.parse(m.endDate || event.endDate) || null,
    image: m.icon || m.image || event.icon || event.image,
    token: tokens[index],
    other: {
      outcome: outcomes[otherIndex],
      probability:
        prices[otherIndex] != null &&
        prices[otherIndex] >= 0 &&
        prices[otherIndex] <= 1
          ? Number(prices[otherIndex]) * 100
          : 100 - Number(value) * 100,
      token: tokens[otherIndex],
    },
    url:
      "https://polymarket.com/event/" +
      encodeURIComponent(slug) +
      ((event.markets?.length > 1 || !event.markets) &&
      m.slug &&
      m.slug !== slug
        ? "/" + encodeURIComponent(m.slug)
        : ""),
  };
}
export const defaults = {
  hiddenThemes: [],
  query: "",
  min: 0,
  max: 100,
  low: "",
  high: "",
  from: "",
  to: "",
  vol: "",
  direction: "",
};
export const sorts = {
  "24h volume": (a, b) => b.volume - a.volume,
  Liquidity: (a, b) => b.liquidity - a.liquidity,
  "Ending soon": (a, b) => (a.end || Infinity) - (b.end || Infinity),
  "Highest probability": (a, b) => b.probability - a.probability,
  "Lowest probability": (a, b) => a.probability - b.probability,
  "Biggest move": (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
};
// Keep one card per market. Prefer the larger probability if both sides qualify.
function matchingSide(m, f, terms) {
  function matches(side, delta) {
    const prob = Math.round(side.probability * 1000) / 1000;
    if (prob < f.min || prob > f.max) return false;
    if (f.direction && !(f.direction === "Up" ? delta > 0 : delta < 0))
      return false;
    const text = [m.title, m.category, side.outcome].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  }
  // Sample cards and older saved Yes/No markets contain only the Yes side.
  const other =
    m.other ??
    (/^yes$/i.test(m.outcome)
      ? { outcome: "No", probability: 100 - m.probability }
      : null);
  const primaryMatches = matches(m, m.delta);
  if (primaryMatches && (!other || m.probability >= other.probability))
    return m;
  const delta = m.delta == null ? null : -m.delta;
  if (other && matches(other, delta)) {
    return {
      ...m,
      outcome: other.outcome,
      probability: other.probability,
      token: other.token,
      delta,
      chart: m.chart?.map((value) => 100 - value),
    };
  }
  return primaryMatches ? m : null;
}

export function selectMarkets(items, f, sort, now = Date.now()) {
  const terms = f.query.toLowerCase().trim().split(/\s+/);
  const results = [];
  for (const m of items) {
    if (f.hiddenThemes.includes(m.category)) continue;
    if (
      m.liquidity < Number(f.low) ||
      (f.high && m.liquidity > Number(f.high)) ||
      m.volume < Number(f.vol)
    )
      continue;
    if (f.from || f.to) {
      const days = (m.end - now) / day;
      if (!m.end || days < Number(f.from) || (f.to && days > Number(f.to)))
        continue;
    }
    const match = matchingSide(m, f, terms);
    if (match) results.push(match);
  }
  return results.sort(sorts[sort]);
}
