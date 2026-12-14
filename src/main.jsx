import React, { useEffect, useRef, useState, useMemo, useId } from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  SlidersHorizontal,
  Star,
  RefreshCw,
  Search,
  X,
  Grid2X2,
  List,
  ExternalLink,
  Copy,
  Check,
  ChartNoAxesColumn,
  Clock3,
  Waves,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
  SearchX,
  LoaderCircle,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import "./mobile.css";
import { Install, usePhone, saveSnapshot, readSnapshot } from "./pwa";
import { samples } from "./sample";
import { defaults, day, selectMarkets } from "./market";
import { Filters, FilterSheet, money, Sort } from "./Filters";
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
      fetch("/api/history?token=" + encodeURIComponent(m.token), {
        signal: ctrl.signal,
      })
        .then((r) => r.json())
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
function Card({ market: m, star, toggle, now, updated, notify }) {
  const [copied, set] = useState(false);
  const up = m.delta >= 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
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
          target="_blank"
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
      <footer>
        <span title={"24h volume: $" + m.volume.toLocaleString()}>
          <ChartNoAxesColumn />
          {money(m.volume)}
        </span>
        <span title={"Liquidity: $" + m.liquidity.toLocaleString()}>
          <Waves />
          {money(m.liquidity)}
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
          target="_blank"
          rel="noopener noreferrer"
          title={linkName}
          aria-label={linkName}
        >
          <ExternalLink />
        </a>
      </footer>
    </article>
  );
}
async function request(query) {
  const r = await fetch("/api/markets?" + query, {
    signal: AbortSignal.timeout(13000),
  });
  if (!r.ok) throw Error();
  return r.json();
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
  const [f, setFilters] = useState(defaults);
  const [sort, setSort] = useState("24h volume");
  const [limit, setLimit] = useState(12);
  const [feed, setFeed] = useState({
    items: [],
    mode: "loading",
    more: false,
    page: 0,
  });
  const [busy, setBusy] = useState(false);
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
  const offlineStars = sample && Object.values(stars).some((m) => !m.art);
  const saved = Object.values(stars).filter(
    (m) => !!m.art === sample || offlineStars,
  );
  const shown = useMemo(
    () => selectMarkets(starred ? saved : feed.items, f, sort, now),
    [starred, stars, feed, f, sort, now],
  );
  const hasFilters = Object.keys(f).some(
    (k) =>
      k !== "query" &&
      (k === "hiddenThemes" ? f.hiddenThemes.length > 0 : f[k] !== defaults[k]),
  );
  const filtered = hasFilters || Boolean(f.query);
  const change = (fields) => {
    setFilters((old) => ({ ...old, ...fields }));
    setLimit(12);
  };
  function toggle(m) {
    setStars((old) => {
      const next = { ...old };
      if (next[m.id]) delete next[m.id];
      else next[m.id] = feed.items.find((item) => item.id === m.id) ?? m;
      return next;
    });
    notify(stars[m.id] ? "Removed from starred" : "Added to starred");
  }
  async function load(append = false, silent = false) {
    if (busy) return;
    setBusy(true);
    try {
      const page = append ? feed.page + 1 : 0;
      const { items, more } = await request("page=" + page);
      setOffline(false);
      const unique = new Map(
        [...(append ? feed.items : []), ...items].map((m) => [m.id, m]),
      );
      const missing = Object.keys(stars).filter(
        (id) => /^\d+$/.test(id) && !unique.has(id),
      );
      const fresh = new Map(unique);
      const updated = Date.now();
      if (!append && items.length) saveSnapshot(items, updated);
      setFeed({
        items: [...unique.values()],
        mode: "live",
        updated,
        page,
        more,
      });
      if (append) setLimit((v) => v + 12);
      else if (!loading && !silent) notify("Markets refreshed");
      if (!append)
        for (let i = 0; i < missing.length; i += 40) {
          try {
            const batch = await request(
              "ids=" + missing.slice(i, i + 40).join(","),
            );
            batch.items.forEach((m) => fresh.set(m.id, m));
          } catch {
            notify("Some stars show last saved prices");
            break;
          }
        }
      setStars((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([id, m]) => [id, fresh.get(id) ?? m]),
        ),
      );
    } catch (error) {
      // A network failure can occur without a browser offline event.
      setOffline(!navigator.onLine || error instanceof TypeError);
      if (loading) {
        const snapshot = await readSnapshot();
        setFeed(
          snapshot
            ? { ...snapshot, mode: "stale", more: false, page: 0 }
            : { items: samples, mode: "sample", more: false, page: 0 },
        );
      } else {
        if (!sample) setFeed((old) => ({ ...old, mode: "stale" }));
        if (!silent)
          notify(
            sample
              ? "Live feed unavailable · showing samples"
              : "Could not load markets · showing last update",
          );
      }
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
    const clock = setInterval(() => setNow(Date.now()), 30000);
    function shortcuts(e) {
      if (document.querySelector("dialog[open]")) return;
      if (
        e.key === "/" &&
        !["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)
      ) {
        e.preventDefault();
        search.current.focus();
      }
      if (e.key === "Escape" && e.target === search.current) {
        change({ query: "" });
        search.current.blur();
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => {
      clearInterval(clock);
      window.removeEventListener("keydown", shortcuts);
    };
  }, []);
  const refresh = useRef();
  refresh.current = (reconnect = false) => {
    if (
      navigator.onLine &&
      !document.hidden &&
      !busy &&
      (reconnect || (feed.page === 0 && !sample))
    )
      load(false, true);
  };
  useEffect(() => {
    const t = setInterval(
      () => refresh.current(offline),
      offline ? 15000 : 120000,
    );
    function resume() {
      if (
        offline ||
        feed.mode === "stale" ||
        Date.now() - feed.updated >= 120000
      )
        refresh.current(offline);
    }
    document.addEventListener("visibilitychange", resume);
    function network() {
      if (!navigator.onLine) setOffline(true);
      else refresh.current(true);
    }
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, [offline, feed.mode, feed.updated]);
  const status = loading
    ? "Connecting"
    : sample
      ? "Sample data"
      : offline
        ? "Offline"
        : feed.mode === "stale"
          ? "Last saved"
          : feed.page
            ? "Loaded"
            : "Live data";
  function navigate(tab) {
    setStarred(tab);
    if (phone) window.scrollTo(0, 0);
  }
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
          <div className="logo">
            <img src="/lens.svg" alt="" />
            Market<span>Lens</span>
          </div>
          {!phone && navigation}
          <div className="utilities">
            <span
              className={"status " + (offline ? "offline" : feed.mode)}
              title={
                sample
                  ? "Illustrative data only. Refresh to retry Polymarket."
                  : feed.updated
                    ? "Updated " + new Date(feed.updated).toLocaleTimeString()
                    : status
              }
            >
              {status}
            </span>
            <Install />
            <button
              className="icon"
              title="Refresh markets"
              aria-label="Refresh markets"
              disabled={busy}
              onClick={() => load()}
            >
              <RefreshCw className={busy ? "spin" : ""} />
            </button>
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
              placeholder="Search markets..."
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
        {!phone && <Filters f={f} change={change} />}
        {feed.updated && (offline || feed.mode === "stale") && (
          <p className="snapshot">
            Saved prices · {new Date(feed.updated).toLocaleString()}
          </p>
        )}
        <div className="toolbar">
          <strong>
            {loading
              ? "Loading…"
              : shown.length.toLocaleString() +
                " market" +
                (shown.length === 1 ? "" : "s")}
          </strong>
          {filtered && (
            <button className="reset" onClick={() => change(defaults)}>
              <RotateCcw size={14} />
              Reset<span> filters</span>
            </button>
          )}
          <Sort
            sort={sort}
            setSort={(v) => {
              setSort(v);
              setLimit(12);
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
        {loading ? (
          <div className="empty glass">
            <LoaderCircle className="spin" />
            Loading Polymarket…
          </div>
        ) : (
          <>
            {starred &&
              saved.some((m) => !feed.items.find((i) => i.id === m.id)) && (
                <p>
                  Markets outside the current feed show last saved prices and
                  may be closed.
                </p>
              )}
            {shown.length === 0 ? (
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
                    No markets match these filters.
                    <button onClick={() => change(defaults)}>
                      Reset filters
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className={"markets" + (list ? " list" : "")}>
                {shown.slice(0, limit).map((m) => (
                  <Card
                    key={m.id}
                    market={m}
                    star={!!stars[m.id]}
                    toggle={() => toggle(m)}
                    now={now}
                    updated={feed.updated}
                    notify={notify}
                  />
                ))}
              </div>
            )}
            {shown.length > limit ? (
              <button
                className="load glass"
                onClick={() => setLimit(limit + 12)}
              >
                Show more markets
              </button>
            ) : (
              feed.more &&
              !starred && (
                <button
                  className="load glass"
                  disabled={busy}
                  onClick={() => load(true)}
                >
                  {busy ? "Loading…" : "Load more from Polymarket"}
                </button>
              )
            )}
            <p>
              {sample
                ? "Sample data only · Links search Polymarket. Refresh to retry live data."
                : "Polymarket · Filters apply to loaded markets. End dates may differ from resolution."}
            </p>
          </>
        )}
      </main>
      {phone && navigation}
      {phone && sheet && (
        <FilterSheet
          filters={f}
          change={change}
          close={() => setSheet(false)}
          items={starred ? saved : feed.items}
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
