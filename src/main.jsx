import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  useDeferredValue,
  useId,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  ChevronDown,
  Layers,
  SlidersHorizontal,
  Star,
  RefreshCw,
  ScanLine,
  Search,
  X,
  Grid2X2,
  List,
  ExternalLink,
  Copy,
  Check,
  ChartNoAxesColumn,
  Clock3,
  ArrowLeftRight,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
  SearchX,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import "./mobile.css";
import "./browse.css";
import { catalogScope, coversScope } from "./scope.js";
import { downloadCatalog, refreshMatches, historyFor } from "./discovery";
import { Install, usePhone } from "./pwa";
import {
  saveSnapshot,
  readSnapshot,
  applyChanges,
  saveChanges,
} from "./snapshot.js";
import { samples } from "./sample";
import {
  presetForDevice,
  unfiltered,
  sameFilters,
  day,
  selectMarkets,
  groupMarkets,
} from "./market";
import { Filters, FilterSheet, money, Sort, ActiveFilters } from "./Filters";
import { Artwork } from "./Artwork";

function useStored(name, initial) {
  const [v, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(name)) ?? initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(v));
    } catch {}
  }, [v]);
  return [v, set];
}
function remaining(end, now) {
  if (!end) return "TBD";
  const t = (end - now) / day;
  return t <= 0
    ? "Pending"
    : t >= 1
      ? Math.floor(t) + "d"
      : t >= 1 / 24
        ? Math.floor(t * 24) + "h"
        : Math.ceil(t * 1440) + "m";
}
const chartCache = new Map();
function Chart({ m, updated }) {
  const id = "fill" + useId().replaceAll(":", "");
  const [points, set] = useState(m.chart);
  const ref = useRef();
  useEffect(() => {
    if (!m.token || m.chart) return;
    const ctrl = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const cache = chartCache.get(m.token);
      if (cache && Date.now() - cache.time < 300000) {
        set(cache.points);
        return;
      }
      historyFor(m.token, ctrl.signal)
        .then((data) => {
          if (Array.isArray(data) && data.length > 1) {
            chartCache.set(m.token, { points: data, time: Date.now() });
            set(data);
          }
        })
        .catch(() => {});
    });
    observer.observe(ref.current);
    return () => {
      ctrl.abort();
      observer.disconnect();
    };
  }, [m.token, updated]);
  if (!points)
    return (
      <div ref={ref} className="chance" title="Outcome probability">
        <div style={{ width: m.probability + "%" }} />
      </div>
    );
  const min = Math.min(...points),
    max = Math.max(...points);
  const line = points
    .map(
      (y, i) =>
        (i ? "L" : "M") +
        ((i * 160) / (points.length - 1)).toFixed(2) +
        " " +
        (max === min ? 23 : 41 - ((y - min) * 37) / (max - min)).toFixed(2),
    )
    .join("");
  return (
    <svg
      ref={ref}
      className="spark"
      viewBox="0 0 160 50"
      preserveAspectRatio="none"
      role="img"
      aria-label="24 hour probability trend"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".25" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + "V50H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={line}
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
function Metrics({ m, now, notify }) {
  const [copied, set] = useState(false);
  const linkName = m.art ? "Search Polymarket" : "Open market on Polymarket";
  const copyName = m.art ? "Copy Polymarket search URL" : "Copy market URL";
  async function copy() {
    try {
      await navigator.clipboard.writeText(m.url);
      set(true);
      setTimeout(() => set(false), 1700);
      notify(m.art ? "Sample search link copied" : "Market link copied");
    } catch {
      window.prompt("Copy this link", m.url);
    }
  }
  return (
    <footer aria-label={"Market details for " + m.title}>
      <span title={"24h volume: $" + m.volume.toLocaleString()}>
        <ChartNoAxesColumn />
        {money(m.volume)}
      </span>
      <span
        className="spread-metric"
        title="Bid–ask spread"
        aria-label={
          m.spreadCents == null
            ? "Spread unavailable"
            : "Spread " + m.spreadCents + " cents"
        }
      >
        <ArrowLeftRight />
        {m.spreadCents == null ? "—" : m.spreadCents + "¢"}
      </span>
      <span
        title={
          m.end
            ? "End date: " + new Date(m.end).toLocaleString()
            : "End date unknown"
        }
      >
        <Clock3 />
        {remaining(m.end, now)}
      </span>
      <button
        onClick={copy}
        className="icon"
        title={copyName}
        aria-label={copyName}
      >
        {copied ? <Check /> : <Copy />}
      </button>
      <a
        className="icon external"
        href={m.url}
        target={import.meta.env.MODE === "android" ? "_self" : "_blank"}
        rel="noopener noreferrer"
        title={linkName}
        aria-label={linkName}
      >
        <ExternalLink />
      </a>
    </footer>
  );
}

function EventCard({ group, stars, toggle, now, updated, notify }) {
  const [selection, select] = useState(null);
  const [expanded, expand] = useState(false);
  const { rows, title, labels } = group;
  const found = rows.findIndex((row) => row.id === selection);
  const index = Math.max(0, found);
  const current = rows[index];
  // Keep the selected option and its link visible when collapsing.
  const visible = expanded ? rows.keys() : [0, Math.max(1, index)];
  return (
    <article className="glass event-card">
      <div className="event-heading">
        <Artwork market={rows[0]} />
        <div>
          <div className="event-caption">
            {rows[0].category}
            <span>·</span>
            <Layers />
            {rows.length} markets
          </div>
          <h2>{title}</h2>
        </div>
      </div>
      <div
        className="options"
        role="group"
        aria-label="Select a market to see its details"
      >
        {Array.from(visible, (i) => {
          const row = rows[i];
          const saved = Boolean(stars[row.id]);
          return (
            <div
              key={row.id}
              className={"option" + (current.id === row.id ? " chosen" : "")}
            >
              <button
                className="select-option"
                aria-pressed={current.id === row.id}
                onClick={() => select(row.id)}
                title={row.title}
              >
                <span>{labels[i]}</span>
                <b>{Number(row.probability.toFixed(1))}%</b>
                <small
                  data-side={row.outcome.toLowerCase()}
                  title={row.outcome}
                >
                  {row.outcome}
                </small>
              </button>
              <button
                aria-pressed={saved}
                className={"icon row-star " + (saved ? "saved" : "")}
                aria-label={(saved ? "Unstar " : "Star ") + labels[i]}
                onClick={() => toggle(row)}
              >
                <Star fill={saved ? "currentColor" : "none"} />
              </button>
            </div>
          );
        })}
      </div>
      {rows.length > 2 && (
        <button
          className="expand-options"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {expanded ? "Show fewer" : "Show " + (rows.length - 2) + " more"}
          <ChevronDown />
        </button>
      )}
      <div className="option-detail">
        <span title={current.title}>24h change</span>
        {(current.chart || current.token) && (
          <div
            className={"option-chart " + (current.delta < 0 ? "down" : "up")}
          >
            <Chart
              key={current.token || current.id + current.outcome}
              m={current}
              updated={updated}
            />
          </div>
        )}
        {current.delta == null ? (
          <span>—</span>
        ) : (
          <span className={current.delta < 0 ? "down" : "up"}>
            {current.delta > 0 ? "+" : ""}
            {Number(current.delta.toFixed(1))}pp
          </span>
        )}
      </div>
      <Metrics key={current.id} m={current} now={now} notify={notify} />
    </article>
  );
}

function Card({ market: m, star, toggle, now, updated, notify }) {
  const up = m.delta >= 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <article
      className="glass card"
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const card = event.currentTarget;
        const bounds = card.getBoundingClientRect();
        card.style.setProperty("--glint-x", event.clientX - bounds.left + "px");
        card.style.setProperty("--glint-y", event.clientY - bounds.top + "px");
      }}
    >
      <div className="cardTop">
        <Artwork market={m} />
        <span className={"badge " + m.category}>
          {m.category}
          {m.art && star && <span className="demoLabel"> · Sample</span>}
        </span>
        <button
          className={"icon star " + (star ? "saved" : "")}
          aria-label={star ? "Unstar market" : "Star market"}
          title={star ? "Remove from starred" : "Star market"}
          aria-pressed={star}
          onClick={toggle}
        >
          <Star size={20} fill={star ? "currentColor" : "none"} />
        </button>
      </div>
      <h2>
        <a
          href={m.url}
          target={import.meta.env.MODE === "android" ? "_self" : "_blank"}
          rel="noopener noreferrer"
          title={m.title}
        >
          {m.title}
        </a>
      </h2>
      <div
        className={
          "prediction " +
          (m.delta == null || m.delta === 0 ? "neutral" : up ? "up" : "down")
        }
      >
        <div className="price" title={m.outcome + " probability"}>
          <div className="quote">
            <b>{Number(m.probability.toFixed(1))}%</b>
            <small data-side={m.outcome.toLowerCase()} title={m.outcome}>
              {m.outcome}
            </small>
          </div>
          {m.delta != null && (
            <span
              className="change"
              title="Change in percentage points over 24 hours"
            >
              {m.delta !== 0 && <Arrow size={15} strokeWidth={2.5} />}
              {Number(Math.abs(m.delta).toFixed(1))}pp <span>24h</span>
            </span>
          )}
        </div>
        <Chart key={m.token || m.outcome} m={m} updated={updated} />
      </div>
      <Metrics m={m} now={now} notify={notify} />
    </article>
  );
}
const batchSize = 18;
function scanAge(updated, now) {
  const minutes = Math.max(0, Math.floor((now - updated) / 60000));
  if (!minutes) return "Scanned just now";
  if (minutes < 60) return "Scanned " + minutes + "m ago";
  if (minutes < 1440) return "Scanned " + Math.floor(minutes / 60) + "h ago";
  return "Scanned " + Math.floor(minutes / 1440) + "d ago";
}

function CatalogScreen({ progress, failed, retry, demo, scope, reset }) {
  return (
    <div className="app startup">
      <div className="startup-content">
        <div className="logo">
          <img src="/lens.svg" alt="" />
          Market<span>Lens</span>
        </div>
        {failed ? (
          <div className="startup-error">
            <strong>Couldn’t load markets</strong>
            <p>Check your connection and try again.</p>
            <button className="glass" onClick={retry}>
              <RefreshCw /> Retry
            </button>
            <button onClick={demo}>Browse sample data</button>
          </div>
        ) : (
          <>
            <div className="startup-track" aria-hidden="true" />
            <div role="status" aria-live="polite">
              {progress.opening
                ? "Opening markets…"
                : progress.retrying
                  ? "Reconnecting…"
                  : scope.to && !scope.from
                    ? "Scanning the next " +
                      scope.to +
                      (scope.to === 1 ? " day…" : " days…")
                    : "Scanning active markets…"}
            </div>
            <small>
              {progress.opening
                ? "Checking saved scan"
                : progress.count
                  ? progress.count.toLocaleString() + " checked"
                  : "Connecting to Polymarket"}
            </small>
          </>
        )}
        {reset && (
          <button className="reset-range" onClick={reset}>
            Use default filters
          </button>
        )}
      </div>
    </div>
  );
}

function App() {
  const phone = usePhone();
  const [sheet, setSheet] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    if (!phone) setSheet(false);
  }, [phone]);
  const [list, setList] = useStored("ml.list", false);
  const [stars, setStars] = useStored("ml.stars", {});
  const [starred, setStarred] = useState(false);
  const [defaults] = useState(() => {
    try {
      return presetForDevice(JSON.parse(localStorage.getItem("ml.filters.v1")));
    } catch {
      return presetForDevice();
    }
  });
  const [preferences, storePreferences] = useStored("ml.filters.v2", {});
  const [query, setQuery] = useState("");
  const f = useMemo(
    () => ({ ...defaults, ...preferences, query }),
    [defaults, preferences, query],
  );
  const scope = useMemo(() => catalogScope(f), [f.from, f.to]);
  const [savedSort, setSort] = useStored("ml.sort", "24h volume");
  const sort = savedSort === "Liquidity" ? "Tightest spread" : savedSort;
  const [limit, setLimit] = useState(batchSize);
  const sentinel = useRef(null);
  const inFlight = useRef(null);
  const [rangeFailed, setRangeFailed] = useState(false);
  const [progress, setProgress] = useState({ count: 0, opening: true });
  const [feed, setFeed] = useState({
    items: [],
    mode: "loading",
  });
  const [busy, setBusy] = useState(null);
  const [issue, setIssue] = useState("");
  const previous = useRef(null);
  const [now, setNow] = useState(Date.now);
  const [toast, setToast] = useState("");
  const timer = useRef();
  const search = useRef();
  function notify(message) {
    clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(""), 3200);
  }
  const sample = feed.mode === "sample";
  const loading = feed.mode === "loading";
  const needsRange = !sample && !starred && !coversScope(feed.scope, scope);
  const saved = useMemo(
    () => Object.values(stars).filter((m) => sample || !m.art),
    [stars, sample],
  );
  const hasSavedOutside = useMemo(() => {
    if (!starred || !saved.length) return false;
    const ids = new Set(feed.items.map((m) => m.id));
    return saved.some((m) => !ids.has(m.id));
  }, [feed.items, saved, starred]);
  const items = starred ? saved : feed.items;
  const deferredFilters = useDeferredValue(f);
  const appliedFilters = coversScope(feed.scope, catalogScope(deferredFilters))
    ? deferredFilters
    : f;
  const shown = useMemo(
    () => (needsRange ? [] : selectMarkets(items, appliedFilters, sort, now)),
    [items, appliedFilters, sort, now, needsRange],
  );
  const groups = useMemo(() => groupMarkets(shown), [shown]);
  const hasFilters = !sameFilters({ ...f, query: "" }, unfiltered);
  const atDefaults = sameFilters(f, defaults);
  const action = atDefaults ? "Clear filters" : "Reset filters";
  useEffect(() => {
    if (coversScope(feed.scope, scope)) previous.current = f;
  }, [feed.scope, scope, f]);
  const change = (fields) => {
    const { query, ...rest } = fields;
    if (query !== undefined) setQuery(query);
    if (Object.keys(rest).length)
      storePreferences((old) => ({ ...old, ...rest }));
    setLimit(batchSize);
  };
  function toggle(m) {
    setStars((old) => {
      const next = { ...old };
      if (next[m.id]) delete next[m.id];
      else next[m.id] = items.find((item) => item.id === m.id) ?? m;
      return next;
    });
    notify(stars[m.id] ? "Removed from starred" : "Added to starred");
  }
  function begin(action) {
    const controller = new AbortController();
    inFlight.current = { controller, scope, action };
    setIssue("");
    setBusy(action);
    return controller;
  }
  function finish(controller) {
    if (inFlight.current?.controller === controller) {
      inFlight.current = null;
      setBusy(null);
    }
  }
  function updateStars(updates) {
    setStars((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, m]) => [id, updates.get(id) ?? m]),
      ),
    );
  }
  async function refreshResults() {
    if (inFlight.current || !shown.length || sample || needsRange) return;
    const controller = begin("refresh");
    const { signal } = controller;
    try {
      const updates = await refreshMatches(shown, { signal });
      if (signal.aborted) return;
      const refreshed = Date.now();
      for (const m of updates.values()) {
        chartCache.delete(m?.token);
        chartCache.delete(m?.other?.token);
      }
      setNow(refreshed);
      setFeed((old) => ({
        ...old,
        items: applyChanges(old.items, updates),
        refreshed,
      }));
      updateStars(updates);
      saveChanges(updates, feed.updated).catch(() =>
        notify("Couldn’t save updated prices on this device"),
      );
      const missing = shown.length - updates.size;
      if (missing)
        setIssue(
          missing.toLocaleString() + " unconfirmed · Keeping last known prices",
        );
      else
        notify(
          "Refreshed " +
            updates.size.toLocaleString() +
            (updates.size === 1 ? " market" : " markets"),
        );
    } catch {
      if (!signal.aborted) setIssue("Refresh failed · Previous prices kept");
    } finally {
      finish(controller);
    }
  }
  async function scan() {
    if (inFlight.current) return;
    const controller = begin("scan");
    const { signal } = controller;
    setRangeFailed(false);
    const starting = loading || feed.mode === "error";
    setProgress({ count: 0, opening: starting });
    if (starting) setFeed({ items: [], mode: "loading" });
    try {
      if (starting) {
        const savedFeed = await readSnapshot();
        if (signal.aborted) return;
        // Old snapshots lack quotes and may have excluded low-liquidity
        // markets. Rebuild once online before applying a spread limit.
        const legacy = savedFeed && !savedFeed.hasSpreads;
        if (
          savedFeed &&
          coversScope(savedFeed.scope, scope) &&
          (!legacy || !navigator.onLine)
        ) {
          if (legacy)
            setIssue(
              "Previous scan has no spreads. Choose Any to see saved markets, then run Full scan when online.",
            );
          setNow(Date.now());
          setFeed({ ...savedFeed, mode: "cached" });
          return;
        }
      }
      setProgress({ count: 0 });
      let lastPaint = 0;
      const byId = await downloadCatalog(
        (count, retrying) => {
          if (signal.aborted || (!retrying && Date.now() - lastPaint < 300))
            return;
          lastPaint = Date.now();
          setProgress({ count, retrying });
        },
        { scope, signal },
      );
      if (signal.aborted) return;
      const items = Array.from(byId.values());
      const updated = Date.now();
      setNow(updated);
      setOffline(false);
      chartCache.clear();
      setFeed({ items, mode: "live", updated, scope });
      updateStars(byId);
      saveSnapshot(items, updated, scope).catch(() =>
        setIssue("Couldn’t save this scan on your device"),
      );
      if (!starting) notify("Full scan complete");
    } catch {
      if (signal.aborted) return;
      setOffline(!navigator.onLine);
      if (starting) setFeed({ items: [], mode: "error" });
      else if (!sample && !coversScope(feed.scope, scope)) setRangeFailed(true);
      else
        setIssue(
          sample ? "Live data unavailable" : "Scan failed · Previous scan kept",
        );
    } finally {
      finish(controller);
    }
  }
  // A narrower selection is covered locally. Cancel obsolete cursor walks
  // and coalesce slider changes before requesting a wider range.
  useEffect(() => {
    if (inFlight.current) {
      // Changing tabs doesn't invalidate a scan of the same range.
      if (
        inFlight.current.scope === scope &&
        (inFlight.current.action === "scan" || !needsRange)
      )
        return;
      inFlight.current.controller.abort();
      inFlight.current = null;
      setBusy(null);
    }
    setRangeFailed(false);
    setProgress({ count: 0, opening: loading });
    if (!needsRange) return;
    const id = setTimeout(scan, loading ? 0 : 300);
    return () => clearTimeout(id);
  }, [scope, starred, sample]);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 30000);
    function shortcuts(e) {
      if (document.querySelector("dialog[open]")) return;
      if (
        e.key === "/" &&
        !["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)
      ) {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape" && e.target === search.current) {
        change({ query: "" });
        search.current.blur();
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => {
      inFlight.current?.controller.abort();
      clearInterval(clock);
      window.removeEventListener("keydown", shortcuts);
    };
  }, []);
  // Render the next batch before the last visible cards reach the viewport.
  // Re-observe after each append so tall screens fill even without a scroll.
  useEffect(() => {
    const target = sentinel.current;
    if (!target || limit >= groups.length) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setLimit((n) => n + batchSize);
      },
      { rootMargin: "0px 0px 1200px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [limit, groups.length, starred, loading]);

  useEffect(() => {
    function network() {
      setOffline(!navigator.onLine);
      setNow(Date.now());
    }
    document.addEventListener("visibilitychange", network);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      document.removeEventListener("visibilitychange", network);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);
  const scanning = busy === "scan";
  const refreshing = busy === "refresh";
  const status = offline
    ? "Offline"
    : scanning
      ? progress.retrying
        ? "Reconnecting…"
        : "Scanning " + (progress.count ? progress.count.toLocaleString() : "…")
      : sample
        ? "Sample data"
        : scanAge(feed.updated, now);
  function navigate(tab) {
    if (tab !== starred) setLimit(batchSize);
    setStarred(tab);
    if (phone) window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (import.meta.env.MODE !== "android") return;
    window.marketLensBack = () => {
      if (sheet) setSheet(false);
      else if (document.querySelector(".menu .popover"))
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      else if (query) change({ query: "" });
      else if (starred) navigate(false);
      else return false;
      return true;
    };
    return () => {
      delete window.marketLensBack;
    };
  }, [sheet, query, starred, phone]);
  if (loading || feed.mode === "error")
    return (
      <CatalogScreen
        progress={progress}
        failed={!loading}
        scope={scope}
        reset={
          coversScope(catalogScope(defaults), scope)
            ? null
            : () => {
                change(defaults);
                setFeed({ items: [], mode: "loading" });
              }
        }
        retry={scan}
        demo={() => setFeed({ items: samples, mode: "sample" })}
      />
    );
  const navigation = (
    <nav>
      <button aria-pressed={!starred} onClick={() => navigate(false)}>
        <Compass />
        Explore
      </button>
      <button aria-pressed={starred} onClick={() => navigate(true)}>
        <Star />
        Starred{saved.length > 0 && <small>{saved.length}</small>}
      </button>
      {phone && (
        <button aria-haspopup="dialog" onClick={() => setSheet(true)}>
          <SlidersHorizontal />
          Filters{hasFilters && <i />}
        </button>
      )}
    </nav>
  );
  return (
    <div className="app">
      <header>
        <div className="wrap">
          <div className="brand">
            <img src="/lens.svg" alt="" />
            <div>
              <div className="logo">MarketLens</div>
              <span
                className="scan-age"
                role="status"
                title={
                  feed.updated
                    ? "Last full scan " +
                      new Date(feed.updated).toLocaleString()
                    : undefined
                }
              >
                {status}
              </span>
            </div>
          </div>
          {!phone && navigation}
          <div className="utilities">
            <Install />
            {!needsRange && (
              <div className="scan-actions">
                {!sample && (
                  <button
                    className="refresh-matches"
                    disabled={
                      !!busy || !shown.length || offline || f !== appliedFilters
                    }
                    title="Update all matching markets, including grouped and offscreen results"
                    onClick={refreshResults}
                  >
                    <RefreshCw className={refreshing ? "spin" : ""} />
                    {refreshing
                      ? "Refreshing…"
                      : "Refresh " + shown.length.toLocaleString()}
                  </button>
                )}
                <button
                  disabled={!!busy || offline}
                  title="Check every market in your date range for new matches"
                  onClick={scan}
                >
                  <ScanLine className={scanning ? "spin" : ""} />
                  {scanning ? "Scanning…" : "Full scan"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <h1>{starred ? "Starred markets" : "Explore markets"}</h1>
          <label className="search glass">
            <Search size={20} />
            <input
              enterKeyHint="search"
              autoCapitalize="none"
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              ref={search}
              maxLength={150}
              placeholder={
                starred ? "Search starred markets..." : "Search markets..."
              }
              aria-label="Search markets"
              value={f.query}
              onChange={(e) => change({ query: e.target.value })}
            />
            {f.query ? (
              <button
                aria-label="Clear search"
                onClick={() => change({ query: "" })}
              >
                <X />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
        </div>
        {!phone && <Filters f={f} change={change} items={items} />}
        {hasFilters && <ActiveFilters f={f} change={change} />}
        {issue && (
          <p className="snapshot" role="alert">
            {issue}
          </p>
        )}
        {feed.updated &&
          !starred &&
          !offline &&
          !scanning &&
          !needsRange &&
          now - feed.updated > 3600000 && (
            <p className="scan-note">
              Use Full scan to find new matches since your last scan.
            </p>
          )}
        {feed.updated && offline && (
          <p className="snapshot">
            Last scan · {new Date(feed.updated).toLocaleString()}
          </p>
        )}
        <div className="toolbar">
          <strong>
            {needsRange
              ? rangeFailed
                ? "Unavailable"
                : "Loading…"
              : shown.length.toLocaleString() +
                " market" +
                (shown.length === 1 ? "" : "s")}
          </strong>
          {groups.length < shown.length && (
            <span className="card-count">
              in {groups.length.toLocaleString()}{" "}
              {groups.length === 1 ? "card" : "cards"}
            </span>
          )}
          {(!phone || !atDefaults) && (
            <button
              aria-label={action}
              title={action}
              className="reset"
              onClick={() => change(atDefaults ? unfiltered : defaults)}
            >
              {atDefaults ? <X size={14} /> : <RotateCcw size={14} />}
              {atDefaults ? "Clear" : "Reset"}
              <span> filters</span>
            </button>
          )}
          <Sort
            sort={sort}
            setSort={(v) => {
              setSort(v);
              setLimit(batchSize);
            }}
          />
          <div className="views glass">
            <button
              aria-label="Grid view"
              aria-pressed={!list}
              onClick={() => setList(false)}
            >
              <Grid2X2 />
            </button>
            <button
              aria-label="List view"
              aria-pressed={list}
              onClick={() => setList(true)}
            >
              <List />
            </button>
          </div>
        </div>
        {hasSavedOutside && (
          <p>
            Markets outside the current feed show last saved prices and may be
            closed.
          </p>
        )}
        {needsRange ? (
          <div className="empty glass" role="status">
            {rangeFailed ? (
              <>
                Couldn’t load this range.
                <button onClick={scan}>Retry</button>
              </>
            ) : (
              <>
                <div className="startup-track" aria-hidden="true" />
                {progress.retrying
                  ? "Reconnecting…"
                  : "Scanning a wider range…"}
                {progress.count > 0 && (
                  <span>{progress.count.toLocaleString()} checked</span>
                )}
              </>
            )}
            <button onClick={() => change(previous.current ?? defaults)}>
              Restore previous filters
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="empty glass">
            {starred && !saved.length ? (
              <>
                <Star size={30} />
                Star a market in Explore to save it here.
                <button onClick={() => setStarred(false)}>
                  Explore markets
                </button>
              </>
            ) : (
              <>
                <SearchX size={32} />
                {busy
                  ? "Looking for matches…"
                  : starred
                    ? "No starred markets match."
                    : "No markets match your filters."}
                {(hasFilters || f.query) && (
                  <button onClick={() => change(unfiltered)}>
                    Clear all filters
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className={"markets" + (list ? " list" : "")}>
            {groups.slice(0, limit).map((group) => {
              const m = group.rows[0];
              return group.rows.length > 1 ? (
                <EventCard
                  key={group.key}
                  group={group}
                  stars={stars}
                  toggle={toggle}
                  now={now}
                  updated={feed.refreshed ?? feed.updated}
                  notify={notify}
                />
              ) : (
                <Card
                  key={m.id}
                  market={m}
                  star={!!stars[m.id]}
                  toggle={() => toggle(m)}
                  now={now}
                  updated={feed.refreshed ?? feed.updated}
                  notify={notify}
                />
              );
            })}
          </div>
        )}
        {groups.length > limit && (
          <div className="card-sentinel" ref={sentinel} aria-hidden="true" />
        )}
        {!needsRange && (
          <p>
            {sample
              ? "Sample data only · Links search Polymarket. Use Full scan to retry."
              : starred
                ? "Starred markets · Saved on this device"
                : "Full scan checks for new matches. End dates may differ from resolution."}
          </p>
        )}
      </main>
      {phone && navigation}
      {phone && sheet && (
        <FilterSheet
          defaults={defaults}
          scope={sample || starred ? null : feed.scope}
          filters={f}
          change={change}
          close={() => setSheet(false)}
          items={items}
          sort={sort}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
