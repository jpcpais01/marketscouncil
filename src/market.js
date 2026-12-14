export const day = 86400000;
export const themes = [
  "Politics",
  "Sports",
  "Crypto",
  "Economy",
  "Tech",
  "Culture",
  "World",
  "Science",
  "Other",
];
const groups = [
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
  ["Science", /science|weather|climate|space|health|temperature/i],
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
  const value = array(m.outcomePrices)[index];
  const slug = event.slug || m.slug;
  if (
    !m.id ||
    typeof outcomes[index] !== "string" ||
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
    token: array(m.clobTokenIds)[index],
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
  theme: "All markets",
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
export function selectMarkets(items, f, sort, now = Date.now()) {
  const terms = f.query.toLowerCase().trim().split(/\s+/);
  return items
    .filter((m) => {
      const days = (m.end - now) / day;
      const prob = Math.round(m.probability * 1000) / 1000;
      return (
        (f.theme === "All markets" || f.theme === m.category) &&
        prob >= f.min &&
        prob <= f.max &&
        m.liquidity >= Number(f.low) &&
        (!f.high || m.liquidity <= Number(f.high)) &&
        m.volume >= Number(f.vol) &&
        (!f.direction || (f.direction === "Up" ? m.delta > 0 : m.delta < 0)) &&
        ((!f.from && !f.to) ||
          (m.end &&
            days >= Number(f.from) &&
            (!f.to || days <= Number(f.to)))) &&
        terms.every((term) =>
          (m.title + " " + m.category + " " + m.outcome)
            .toLowerCase()
            .includes(term),
        )
      );
    })
    .sort(sorts[sort]);
}
