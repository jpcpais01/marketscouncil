export const day = 86400000;
export const themes = [
  "Politics",
  "Sports",
  "Crypto",
  "Economy",
  "Tech",
  "Tweets",
  "Culture",
  "World",
  "Weather",
  "Mentions",
  "Esports",
  "Up or down",
  "Stocks",
  "Elections",
  "Science",
  "Other",
];
// Distinctive question formats take priority over broad or misleading event tags.
const formats = [
  [
    "Tweets",
    /\b(?:re)?tweets?\b|\btweet(?:ed|ing)\b|\btwitter\b|\b(?:x|truth social) posts?\b|\bposts? (?:on|to) (?:x\b|truth social)|\bpost count\b|\b(?:elon musk|trump)\s+(?:#\s*)?posts\b|\bhow many posts will\b|\b(?:tweet|post) tracker\b/i,
  ],
  ["Mentions", /\bmentions?\b|\bwhat will .+ (?:say|mention)\b/i],
  ["Up or down", /\bup (?:or |and )?down\b/i],
  [
    "Esports",
    /\b(?:e[ -]?sports|valorant|counter strike|cs2|dota 2|league of legends)\b/i,
  ],
  ["Stocks", /\b(?:stocks?|equities|nasdaq|s&p 500|dow jones|ipo)\b/i],
  ["Elections", /\b(?:elections?|electoral|primaries|presidential nominee)\b/i],

  [
    "Weather",
    /\b(weather|temperatures?|rainfall|snowfall|hurricanes?|tornadoes|tornado|typhoons?|precipitation|hottest|coldest|heatwave)\b/i,
  ],
];
const groups = [
  ["Crypto", /crypto|bitcoin|ethereum|solana|blockchain|altcoin|\bbtc\b/i],
  [
    "Sports",
    /sports|soccer|basketball|football|cricket|boxing|ufc|nfl|nba|mlb|nhl|fifa|tennis|f1\b|champions league|premier league|esports/i,
  ],
  [
    "Tech",
    /tech|artificial intelligence|\bai\b|openai|spacex|gpt|apple|tesla|nvidia/i,
  ],
  [
    "Economy",
    /econom|finance|fed rate|interest rate|inflation|gdp|recession|commodities|s&p/i,
  ],
  ["Science", /science|climate|\bspace\b|health/i],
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
function category(event, market, labels) {
  const tags = labels.join(" ");
  const evidence = [
    tags,
    event.title,
    market.question,
    event.slug?.replaceAll("-", " "),
  ].join(" ");
  const format = formats.find(([, re]) => re.test(evidence));
  if (format) return format[0];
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
// Gamma can report a tiny "spread" on a one-sided book. Require both
// quotes. Complementary outcomes have the same gap in opposite order.
function spreadCents({ bestBid, bestAsk }) {
  const bid = Number(bestBid);
  const ask = Number(bestAsk);
  if (!(bid > 0 && ask >= bid && ask < 1)) return null;
  // Remove floating point noise at inclusive limits such as 0.85 - 0.83.
  return Number(((ask - bid) * 100).toFixed(8));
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
  const tags = [
    ...new Set(
      [...array(event.tags), ...array(m.tags)]
        .map((tag) => (typeof tag === "string" ? tag : tag?.label || tag?.slug))
        .filter((label) => typeof label === "string" && label.trim()),
    ),
  ];
  return {
    id: String(m.id),
    eventKey: String(event.id || event.slug || ""),
    eventTitle: event.title || "",
    option: String(m.groupItemTitle ?? "").trim(),
    tags,
    title: m.question,
    category: category(event, m, tags),
    outcome: outcomes[index],
    probability: Number(value) * 100,
    delta:
      m.oneDayPriceChange == null
        ? null
        : Number(m.oneDayPriceChange) * 100 * (index === 0 ? 1 : -1),
    spreadCents: spreadCents(m),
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
export const unfiltered = {
  hiddenThemes: [],
  muted: "",
  side: "",
  query: "",
  min: 0,
  max: 100,
  maxSpread: "",
  from: "",
  to: "",
  vol: "",
  direction: "",
};
export const defaults = {
  ...unfiltered,
  hiddenThemes: ["Sports", "Crypto", "Tweets", "Weather"],
  min: 80,
  max: 95,
  maxSpread: 2,
  to: 30,
};

// Keep the device's previous exclusions from More as part of its reset preset.
export function presetForDevice(previous) {
  const extras = themes
    .slice(9)
    .filter((theme) => previous?.hiddenThemes?.includes(theme));
  return {
    ...defaults,
    hiddenThemes: [...defaults.hiddenThemes, ...extras],
    muted: typeof previous?.muted === "string" ? previous.muted : "",
  };
}

export function sameFilters(a, b) {
  return Object.keys(unfiltered).every((key) => {
    if (key === "hiddenThemes")
      return (
        a.hiddenThemes.length === b.hiddenThemes.length &&
        a.hiddenThemes.every((theme) => b.hiddenThemes.includes(theme))
      );
    return a[key] === b[key];
  });
}

export const sorts = {
  "24h volume": (a, b) => b.volume - a.volume,
  "Tightest spread": (a, b) =>
    (a.spreadCents ?? Infinity) - (b.spreadCents ?? Infinity),
  "Ending soon": (a, b) => (a.end || Infinity) - (b.end || Infinity),
  "Highest probability": (a, b) => b.probability - a.probability,
  "Lowest probability": (a, b) => a.probability - b.probability,
  "Biggest move": (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
};
// Keep one result per market. Prefer the larger probability if both sides qualify.
function matchingSide(m, f, terms) {
  function matches(side, delta) {
    if (f.side && side.outcome.toLowerCase() !== f.side.toLowerCase())
      return false;
    const prob = Math.round(side.probability * 1000) / 1000;
    if (prob < f.min || prob > f.max) return false;
    if (f.direction && !(f.direction === "Up" ? delta > 0 : delta < 0))
      return false;
    if (!terms.length) return true;
    const text = searchText(m);
    return terms.every(
      (term) =>
        text.includes(term) || side.outcome.toLowerCase().includes(term),
    );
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
  const terms = f.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const results = [];
  const muted = phrases(f.muted)
    .map((term) => term.replace(/[^\p{L}\p{N}]+/gu, " ").trim())
    .filter(Boolean);
  for (const m of items) {
    if (f.hiddenThemes.includes(m.category)) continue;
    if (muted.length) {
      const text = " " + searchText(m).replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
      if (muted.some((term) => text.includes(" " + term + " "))) continue;
    }
    if (
      (f.maxSpread !== "" &&
        f.maxSpread != null &&
        (m.spreadCents == null || m.spreadCents > f.maxSpread)) ||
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

// Source market objects are replaced on refresh. Reuse the text across
// keystrokes and both outcomes without serializing it into saved snapshots.
const searchIndex = new WeakMap();
function searchText(m) {
  let text = searchIndex.get(m);
  if (text === undefined) {
    text = [m.title, m.eventTitle, m.option, m.category, ...(m.tags || [])]
      .join(" ")
      .toLowerCase();
    searchIndex.set(m, text);
  }
  return text;
}
export function phrases(value = "") {
  return [
    ...new Set(
      value
        .toLowerCase()
        .split(",")
        .map((word) => word.trim())
        .filter((label) => typeof label === "string" && label.trim()),
    ),
  ];
}

// Some deadline ladders are published as separate single-market events.
const deadline =
  /^(.{10,}?)\s+by\s+((?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)\??$/i;

export function groupMarkets(matches) {
  const events = new Map();
  for (const m of matches) {
    const key = m.eventKey ? "event:" + m.eventKey : "market:" + m.id;
    if (!events.has(key)) events.set(key, []);
    events.get(key).push(m);
  }
  const groups = new Map();
  for (const [key, rows] of events) {
    const date = rows.length === 1 && rows[0].title.match(deadline);
    const groupKey = date ? "deadline:" + date[1].toLowerCase() : key;
    if (!groups.has(groupKey))
      groups.set(groupKey, { key: groupKey, rows: [] });
    groups.get(groupKey).rows.push(...rows);
  }
  return [...groups.values()].map((group) => {
    const { rows } = group;
    const dates = rows.map((m) => m.title.match(deadline));
    const sameStem =
      dates[0] &&
      dates.every((d) => d && d[1].toLowerCase() === dates[0][1].toLowerCase());
    const title = sameStem ? dates[0][1] : rows[0].eventTitle || rows[0].title;
    const labels = rows.map((m, i) =>
      sameStem ? "By " + dates[i][2] : m.option || m.title,
    );
    const distinct = new Set(labels).size === labels.length;
    return {
      ...group,
      title,
      labels: distinct ? labels : rows.map((m) => m.title),
    };
  });
}
