import React from "react";
import { useState } from "react";
import {
  Landmark,
  Globe2,
  Atom,
  CloudSun,
  Trophy,
  Bitcoin,
  Cpu,
  ChartNoAxesCombined,
  Clapperboard,
  Music,
  Sparkles,
  Hexagon,
  Flag,
  Coins,
} from "lucide-react";
export const icons = {
  Politics: Landmark,
  World: Globe2,
  Weather: CloudSun,
  Science: Atom,
  Sports: Trophy,
  Crypto: Bitcoin,
  Economy: ChartNoAxesCombined,
  Tech: Cpu,
  Culture: Clapperboard,
  Other: Hexagon,
};
const artIcons = { music: Music, ai: Sparkles, flag: Flag, gold: Coins };
const colors = {
  btc: "#ff9400",
  bank: "#284763",
  space: "#10152b",
  eth: "#647ff9",
  ball: "#eb651b",
  flag: "#25458a",
  ai: "#119378",
  gold: "#eba945",
  football: "#285897",
};
export function Artwork({ market: m }) {
  const [failed, fail] = useState(false);
  const Icon = artIcons[m.art] || icons[m.category];
  if (m.image && !failed)
    return (
      <img
        className="thumb"
        src={m.image}
        alt=""
        loading="lazy"
        onError={() => fail(true)}
      />
    );
  return (
    <span
      className={"thumb " + (m.art || "")}
      style={{ backgroundColor: colors[m.art] || "#5479eb" }}
    >
      {m.art === "btc" ? (
        <Bitcoin
          size={36}
          strokeWidth={3}
          style={{ transform: "rotate(14deg)" }}
        />
      ) : m.art === "bank" ? (
        <svg viewBox="0 0 48 48">
          <path fill="#6887a0" d="M0 0h48v48H0z" />
          <path fill="#bfd0da" d="M0 27 28 9l20 9v30H0" />
          <path fill="#263441" d="M0 31 27 19l21 6v23H0" />
          {Array.from({ length: 10 }, (_, i) => (
            <g
              key={i}
              transform={
                "translate(" +
                (i * 5.5 - 2) +
                "," +
                (Math.abs(i - 5) * 2 + 19) +
                ")"
              }
            >
              <path fill="#dddcd2" d="M0 0h4v30H0z" />
              <path fill="#978f85" d="M2.4 0H4v30H2.4z" />
              <path stroke="white" d="M-1 0h6M0 2h4" />
            </g>
          ))}
          <path
            d="M0 28 27 10l21 9M0 33 27 19l21 6"
            fill="none"
            stroke="#f8f6e8"
            strokeWidth="2"
          />
          <path d="M0 29 27 12l21 8" stroke="#4b4a47" fill="none" />
          <text
            fill="#292e39"
            fontSize="2.7"
            transform="translate(4 29) skewY(-28)"
          >
            FEDERAL RESERVE
          </text>
        </svg>
      ) : m.art === "flag" ? (
        <svg viewBox="0 0 48 48">
          <g transform="rotate(-13 24 24)">
            <rect x="-10" y="-10" width="72" height="70" fill="white" />
            {Array.from({ length: 9 }, (_, i) => (
              <path
                key={i}
                d={`M-12 ${i * 8 - 8}q20 -6 33 0t45 -1`}
                stroke="#d33344"
                strokeWidth="4"
                fill="none"
              />
            ))}
            <path fill="#193678" d="M-10-10H26V25Q10 19-10 26Z" />
            {Array.from({ length: 30 }, (_, i) => (
              <text
                key={i}
                x={(i % 5) * 5 - 1}
                y={Math.floor(i / 5) * 4 + 1}
                fontSize="4"
                fill="white"
              >
                ★
              </text>
            ))}
          </g>
        </svg>
      ) : m.art === "eth" ? (
        <svg viewBox="0 0 48 48">
          <path d="m24 4-12 20 12 7 12-7" fill="#fff" />
          <path d="M24 4v27l12-7" fill="#c7d4ff" />
          <path d="m12 24 12-6 12 6-12 7" fill="#334897" opacity=".55" />
          <path fill="white" d="m12 26 12 18 12-18-12 8" />
          <path fill="#b5c5fc" d="M24 44V34l12-8" />
        </svg>
      ) : m.art === "space" ? (
        <svg viewBox="0 0 48 48">
          <path fill="white" d="m6 13 8 0 9 9-5 3zm16 15 5-3 12 10h-8z" />
          <path fill="#b9dfff" d="M3 37Q22 17 47 10 26 18 12 37" />
        </svg>
      ) : m.art === "ball" ? (
        <svg viewBox="0 0 48 48">
          <g
            transform="rotate(-32 24 24)"
            stroke="#492815"
            strokeWidth="2"
            fill="none"
          >
            <path d="M-12 24h78M24-11v71M-5-7Q34 25-4 55M53-7Q14 25 52 55" />
          </g>
        </svg>
      ) : (
        <Icon size={28} />
      )}
    </span>
  );
}

export function Background() {
  return (
    <svg
      className="backdrop"
      viewBox="0 0 1440 940"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="silk" x1="0" y1=".5" x2="1" y2=".65">
          <stop stopColor="#474595" />
          <stop offset=".25" stopColor="#5964b4" stopOpacity=".06" />
          <stop offset=".43" stopColor="#7f9afa" stopOpacity=".06" />
          <stop offset=".59" stopColor="#838aff" />
          <stop offset=".82" stopColor="#425bc7" stopOpacity=".28" />
          <stop offset=".94" stopColor="#b2b4ff" />
          <stop offset="1" stopColor="#393391" />
        </linearGradient>
        <linearGradient id="fold" x1="0" y1="0" x2=".28" y2=".96">
          <stop stopColor="#030408" />
          <stop offset=".4" stopColor="#222954" />
          <stop offset=".49" stopColor="#4a4997" />
          <stop offset=".56" stopColor="#a4acff" />
          <stop offset=".63" stopColor="#292257" />
          <stop offset="1" stopColor="#07070c" stopOpacity="0" />
        </linearGradient>
        <filter id="soft">
          <feGaussianBlur stdDeviation="30" />
        </filter>
        <path
          id="curve"
          d="M-120 210 C230 660 570 612 802 258 S1210 305 1560 96"
        />
      </defs>
      <use
        href="#curve"
        fill="none"
        stroke="url(#silk)"
        strokeWidth="115"
        filter="url(#soft)"
        opacity=".55"
      />
      <path
        d="M-120 210 C230 660 570 612 802 258 S1210 305 1560 96 C1260 345 1060 -80 810 355 S80 760-120 210"
        fill="url(#fold)"
        opacity=".6"
      />
      <use href="#curve" fill="none" stroke="url(#silk)" strokeWidth="2" />
      <path
        d="M-150 730 C210 100 650 1040 1000 390 S1360 460 1550 -120 C1360 840 1190 110 1070 500 S150 170 -150 950"
        fill="url(#fold)"
        opacity=".52"
      />
      <path
        d="M-150 730 C210 100 650 1040 1000 390 S1360 460 1550 -120"
        fill="none"
        stroke="url(#silk)"
        strokeWidth="2"
        opacity=".8"
      />
    </svg>
  );
}
