import React, { useState, useRef, useEffect } from "react";
import {
  Check,
  X,
  Plus,
  ChevronDown,
  EyeOff,
  CalendarDays,
  SlidersHorizontal,
  ArrowDownWideNarrow,
} from "lucide-react";
import { icons } from "./Artwork";
import { Sheet } from "./pwa";
import { catalogScope, coversScope } from "./scope.js";
import {
  themes,
  sorts,
  selectMarkets,
  phrases,
  sameFilters,
  unfiltered,
} from "./market";

export function money(value) {
  return (
    "$" +
    new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value)
  );
}
function Menu({ label, children, className = "", name }) {
  const [open, set] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    function outside(e) {
      if (!ref.current.contains(e.target)) set(false);
    }
    function escape(e) {
      if (e.key === "Escape") {
        set(false);
        ref.current.querySelector("button").focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={ref} className={"menu " + className}>
      <button aria-expanded={open} aria-label={name} onClick={() => set(!open)}>
        {label}
      </button>
      {open && <div className="popover">{children(() => set(false))}</div>}
    </div>
  );
}
function Choice({ onClick, active, children }) {
  return (
    <button className={"choice " + (active ? "active" : "")} onClick={onClick}>
      {children}
      {active && <Check size={16} />}
    </button>
  );
}

function SpreadLimit({ f, change }) {
  const value = f.maxSpread;
  return (
    <div
      className="range spread-limit"
      role="group"
      aria-label="Maximum bid–ask spread"
    >
      <div>
        <label htmlFor="spread-limit">Max spread</label>
        <label className="spread-input">
          <input
            id="spread-limit"
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            step="any"
            placeholder="Any"
            aria-label="Max spread in cents"
            value={value}
            onChange={(e) => {
              const input = e.target.value;
              change({
                maxSpread:
                  input === "" ? "" : Math.min(100, Math.max(0, Number(input))),
              });
            }}
          />
          {value !== "" && "¢"}
        </label>
      </div>
      <div className="spread-presets">
        {["", 0.5, 1, 2, 5].map((limit) => (
          <button
            key={limit}
            type="button"
            aria-pressed={value === limit}
            onClick={() => change({ maxSpread: limit })}
          >
            {limit === "" ? "Any" : limit + "¢"}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProbabilityRange({ f, change }) {
  const max = 100;
  const left = f.min;
  const right = f.max;
  const [active, setActive] = useState(0);
  function adjust(i, v) {
    change(i === 0 ? { min: Math.min(v, right) } : { max: Math.max(v, left) });
  }
  return (
    <div className="range">
      <div>
        Probability
        <span>
          {left}% – {right}%
        </span>
      </div>
      <div
        className="track"
        style={{
          "--left": (left / max) * 100 + "%",
          "--right": (right / max) * 100 + "%",
        }}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const pos = Math.round(((e.clientX - rect.x) / rect.width) * max);
          const i = pos < (left + right) / 2 ? 0 : 1;
          adjust(i, pos);
          setActive(i);
        }}
      >
        {[left, right].map((v, i) => (
          <input
            key={i}
            type="range"
            min="0"
            max={max}
            value={v}
            aria-label={i ? "Maximum probability" : "Minimum probability"}
            aria-valuetext={v + "%"}
            style={{
              zIndex:
                (left === right
                  ? left === max
                    ? 0
                    : left === 0
                      ? 1
                      : active
                  : active) === i
                  ? 2
                  : 1,
            }}
            onPointerDown={() => setActive(i)}
            onChange={(e) => adjust(i, +e.target.value)}
          />
        ))}
      </div>
    </div>
  );
}
const endings = {
  "Any time": "",
  "Next 24 hours": 1,
  "Next 7 days": 7,
  "Next 30 days": 30,
  "Next 90 days": 90,
  "Next year": 365,
};
function Themes({ f, change, items }) {
  const { hiddenThemes, muted } = f;
  const [more, setMore] = useState(false);
  const hiddenWords = phrases(muted);
  const availableTags = React.useMemo(() => {
    const counts = new Map();
    const knownThemes = new Set(themes.map((t) => t.toLowerCase()));
    for (const m of items)
      for (const tag of m.tags || []) {
        if (
          tag.length > 32 ||
          tag.includes(",") ||
          knownThemes.has(tag.toLowerCase()) ||
          /^(recurring|featured|hide from new|all)$/i.test(tag)
        )
          continue;
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  }, [items]);
  const lastWord = muted.split(",").at(-1).trim().toLowerCase();
  const suggestions =
    lastWord && !availableTags.some((tag) => tag.toLowerCase() === lastWord)
      ? availableTags.filter((tag) => tag.toLowerCase().includes(lastWord))
      : [];
  const tags = (suggestions.length ? suggestions : availableTags).slice(0, 12);
  function themeButton(theme) {
    const hidden = hiddenThemes.includes(theme);
    const Icon = hidden ? EyeOff : icons[theme];
    return (
      <button
        key={theme}
        type="button"
        aria-pressed={hidden}
        title={(hidden ? "Show " : "Hide ") + theme}
        onClick={() =>
          change({
            hiddenThemes: hidden
              ? hiddenThemes.filter((item) => item !== theme)
              : [...hiddenThemes, theme],
          })
        }
      >
        <Icon aria-hidden="true" />
        {theme}
      </button>
    );
  }
  const main = themes.slice(0, 9),
    extra = themes.slice(9);
  const extras =
    extra.filter((t) => hiddenThemes.includes(t)).length + hiddenWords.length;
  return (
    <div className="theme-section">
      <div className="themes" role="group" aria-labelledby="hide-themes">
        <div className="theme-heading">
          <span id="hide-themes">Hide themes</span>
          {(hiddenThemes.length > 0 || muted) && (
            <button
              type="button"
              onClick={() => change({ hiddenThemes: [], muted: "" })}
            >
              Show all
            </button>
          )}
        </div>
        <div className="theme-options">
          {main.map(themeButton)}
          <button
            className="extras"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            {more ? <ChevronDown /> : <Plus />}
            {more ? "Less" : extras ? "More (" + extras + ")" : "More"}
          </button>
        </div>
      </div>
      {more && (
        <div className="extra-themes">
          <div className="theme-options">{extra.map(themeButton)}</div>
          <label className="mute-words">
            Hide words or phrases
            <input
              value={muted}
              maxLength={400}
              placeholder="e.g. Elon Musk, Bitcoin, NBA"
              onChange={(e) => change({ muted: e.target.value })}
            />
            <small>
              Separate phrases with commas. Matches titles, options and tags.
            </small>
          </label>
          {tags.length > 0 && (
            <div className="tag-suggestions">
              {tags.map((tag) => {
                const key = tag.toLowerCase(),
                  hidden = hiddenWords.includes(key);
                return (
                  <button
                    key={tag}
                    aria-pressed={hidden}
                    onClick={() => {
                      const words = suggestions.length
                        ? phrases(muted.slice(0, muted.lastIndexOf(",") + 1))
                        : hiddenWords;
                      change({
                        muted: (hidden
                          ? words.filter((t) => t !== key)
                          : [...words, key]
                        ).join(", "),
                      });
                    }}
                  >
                    {hidden ? <EyeOff /> : <Plus />}
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
function QuickFilters({ f, change }) {
  return (
    <div className="quick">
      <div role="group" aria-label="Outcome">
        {["", "Yes", "No"].map((side) => (
          <button
            key={side}
            aria-pressed={f.side === side}
            onClick={() => change({ side })}
          >
            {side || "Either side"}
          </button>
        ))}
      </div>
      <button
        aria-pressed={f.min === 80 && f.max === 95}
        onClick={() =>
          change(
            f.min === 80 && f.max === 95
              ? { min: 0, max: 100 }
              : { min: 80, max: 95 },
          )
        }
      >
        80–95%
      </button>
      <button
        aria-pressed={f.to === 7 && !f.from}
        onClick={() => change({ from: "", to: f.to === 7 && !f.from ? "" : 7 })}
      >
        Next 7 days
      </button>
    </div>
  );
}
export function ActiveFilters({ f, change }) {
  const words = phrases(f.muted);
  const entries = [
    ...f.hiddenThemes.map((t) => [
      "Hide " + t,
      { hiddenThemes: f.hiddenThemes.filter((v) => v !== t) },
    ]),
    ...words.map((t) => [
      "Mute “" + t + "”",
      { muted: words.filter((v) => v !== t).join(", ") },
    ]),
    f.side && [f.side + " only", { side: "" }],
    (f.min !== 0 || f.max !== 100) && [
      f.min + "–" + f.max + "%",
      { min: 0, max: 100 },
    ],
    f.maxSpread !== "" && ["Spread ≤ " + f.maxSpread + "¢", { maxSpread: "" }],
    (f.from || f.to) && [
      (f.from || 0) + "–" + (f.to || "∞") + " days",
      { from: "", to: "" },
    ],
    f.vol && ["Volume ≥ " + money(+f.vol), { vol: "" }],
    f.direction && ["24h " + f.direction, { direction: "" }],
  ].filter(Boolean);
  return (
    <div className="active-filters" aria-label="Active filters">
      {entries.map(([label, fields]) => (
        <button
          key={label}
          aria-label={"Remove filter: " + label}
          onClick={() => change(fields)}
        >
          <span>{label}</span>
          <X />
        </button>
      ))}
    </div>
  );
}
function AdvancedFields({ form, set }) {
  function field(key, label) {
    return (
      <label>
        {label}
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          placeholder={key === "to" ? "No limit" : "0"}
          value={form[key]}
          onChange={(e) => set({ ...form, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <div>
        {field("from", "Min days left")}
        {field("to", "Max days left")}
      </div>
      {field("vol", "Min 24h volume ($)")}
      <label>
        24h price movement
        <select
          value={form.direction}
          onChange={(e) => set({ ...form, direction: e.target.value })}
        >
          <option value="">All directions</option>
          <option>Up</option>
          <option>Down</option>
        </select>
      </label>
    </>
  );
}
function invalidRange(form) {
  return form.to !== "" && +form.to < +form.from;
}
export function FilterSheet({
  defaults,
  scope,
  filters,
  change,
  close,
  items,
  sort,
}) {
  const [draft, set] = useState(filters);
  const edit = (fields) => set((old) => ({ ...old, ...fields }));
  const custom =
    draft.from !== "" || !Object.values(endings).includes(draft.to);
  const invalid = invalidRange(draft);
  const atDefaults = sameFilters({ ...draft, query: "" }, defaults);
  const count =
    scope && !coversScope(scope, catalogScope(draft))
      ? null
      : selectMarkets(items, draft, sort).length;
  return (
    <Sheet title="Filters" close={close}>
      <div className="sheet-content">
        <Themes f={draft} change={edit} items={items} />
        <QuickFilters f={draft} change={edit} />
        <ProbabilityRange f={draft} change={edit} />
        <SpreadLimit f={draft} change={edit} />
        <label className="end-picker">
          Time to end
          <select
            value={custom ? "custom" : draft.to}
            onChange={(e) =>
              edit({ from: "", to: Number(e.target.value) || "" })
            }
          >
            {custom && (
              <option value="custom" disabled>
                Custom range
              </option>
            )}
            {Object.entries(endings).map(([name, value]) => (
              <option key={name} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <details>
          <summary>
            More filters <ChevronDown />
          </summary>
          <form
            id="mobile-advanced"
            onSubmit={(e) => {
              e.preventDefault();
              if (!invalid) {
                change(draft);
                close();
                window.scrollTo(0, 0);
              }
            }}
          >
            <AdvancedFields form={draft} set={set} />
          </form>
        </details>
        {invalid && <p role="alert">Maximum must be at least the minimum.</p>}
      </div>
      <div className="sheet-actions">
        <button
          onClick={() =>
            set({
              ...(atDefaults ? unfiltered : defaults),
              query: filters.query,
            })
          }
        >
          {atDefaults ? "Clear" : "Reset"}
        </button>
        <button className="apply" form="mobile-advanced" disabled={invalid}>
          {count == null
            ? "Scan new range"
            : "Show " +
              count.toLocaleString() +
              (count === 1 ? " market" : " markets")}
        </button>
      </div>
    </Sheet>
  );
}
function MoreFilters({ filters, change, close }) {
  const [form, set] = useState(filters);
  const invalid = invalidRange(form);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) {
          change(form);
          close();
        }
      }}
    >
      <strong>More filters</strong>
      <AdvancedFields form={form} set={set} />
      {invalid && <small>Maximum must be at least the minimum.</small>}
      <div>
        <button
          type="button"
          onClick={() =>
            set({
              ...form,
              from: "",
              to: "",
              vol: "",
              direction: "",
            })
          }
        >
          Clear
        </button>
        <button className="primary" disabled={invalid}>
          Apply filters
        </button>
      </div>
    </form>
  );
}
export function Filters({ f, change, items }) {
  const custom = f.from !== "" || !Object.values(endings).includes(f.to);
  const endLabel = custom
    ? (f.from || 0) + "–" + (f.to || "∞") + " days"
    : Object.keys(endings).find((key) => endings[key] === f.to);
  return (
    <section className="filters glass" aria-label="Market filters">
      <Themes f={f} change={change} items={items} />
      <QuickFilters f={f} change={change} />
      <div className="controls">
        <ProbabilityRange f={f} change={change} />
        <SpreadLimit f={f} change={change} />
        <div className="ending">
          Time to end
          <Menu
            name={"Time to end: " + endLabel}
            label={
              <>
                <CalendarDays />
                {endLabel}
                <ChevronDown size={15} />
              </>
            }
          >
            {(close) =>
              Object.entries(endings).map(([label, to]) => (
                <Choice
                  key={label}
                  active={label === endLabel}
                  onClick={() => {
                    change({ from: "", to });
                    close();
                  }}
                >
                  {label}
                </Choice>
              ))
            }
          </Menu>
        </div>
        <Menu
          className={
            "more " + (f.direction || f.vol || custom ? "applied" : "")
          }
          label={
            <>
              <SlidersHorizontal />
              More filters
            </>
          }
        >
          {(close) => <MoreFilters filters={f} change={change} close={close} />}
        </Menu>
      </div>
    </section>
  );
}
export function Sort({ sort, setSort }) {
  return (
    <Menu
      className="sort"
      name={"Sort by " + sort}
      label={
        <>
          <ArrowDownWideNarrow />
          {sort}
          <ChevronDown size={15} />
        </>
      }
    >
      {(close) =>
        Object.keys(sorts).map((key) => (
          <Choice
            key={key}
            active={sort === key}
            onClick={() => {
              setSort(key);
              close();
            }}
          >
            {key}
          </Choice>
        ))
      }
    </Menu>
  );
}
