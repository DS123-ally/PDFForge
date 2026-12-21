"use client";

import { useChristmasTheme } from "@/hooks/use-christmas-theme";
import styles from "./christmas-top.module.css";

export function ChristmasAccent({
  kind,
}: {
  kind: "hat" | "lights" | "holly" | "ribbon" | "uploadSnow" | "heroSnow";
}) {
  const active = useChristmasTheme();
  if (!active) return null;
  if (kind === "heroSnow")
    return (
      <div aria-hidden="true" className={styles.heroSnow}>
        {Array.from({ length: 14 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${3 + ((i * 43) % 94)}%`,
              top: `${(i * 31) % 90}%`,
              animationDelay: `-${i * 2.3}s`,
            }}
          >
            {i % 3 === 0 ? "❄" : "•"}
          </i>
        ))}
      </div>
    );
  if (kind === "lights")
    return (
      <div aria-hidden="true" className={styles.lights}>
        <svg viewBox="0 0 1200 18" preserveAspectRatio="none" focusable="false">
          <path
            d="M0 3 Q150 14 300 3 T600 3 T900 3 T1200 3"
            fill="none"
            stroke="#607868"
            strokeWidth="1"
          />
        </svg>
        {Array.from({ length: 27 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${2 + i * 3.65}%`,
              top: `${4 + Math.sin(i * 0.65) * 3}px`,
              background: ["#c62828", "#d8a633", "#28764a"][i % 3],
              color: ["#c62828", "#d8a633", "#28764a"][i % 3],
              animationDelay: `-${i * 0.8}s`,
            }}
          />
        ))}
      </div>
    );
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={kind === "uploadSnow" ? "0 0 800 20" : "0 0 100 80"}
      preserveAspectRatio={kind === "uploadSnow" ? "none" : "xMidYMid meet"}
      className={styles[kind]}
    >
      {kind === "hat" && (
        <g transform="rotate(-14 55 54)">
          <path
            d="M25 56 Q31 32 36 18 Q18 15 15 35 L5 33 Q5 4 32 6 Q56 -4 72 18 Q85 35 87 56Z"
            fill="#b91c1c"
          />
          <path
            d="M32 46 Q39 23 45 18 Q57 15 67 27"
            stroke="#ef4444"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
            opacity=".7"
          />
          <path
            d="M58 24 Q56 39 65 49"
            stroke="#8f1620"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            opacity=".45"
          />
          <rect x="20" y="51" width="72" height="20" rx="9" fill="#fffafa" />
          <path
            d="M27 55 Q56 51 85 55"
            stroke="#e3e9ee"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="17" cy="34" r="11" fill="#fffafa" />
        </g>
      )}
      {kind === "holly" && (
        <g>
          <path
            d="M48 46 Q22 40 15 12 L28 17 29 5 40 22 52 18 Q45 33 48 46M49 46 Q63 14 88 15 L81 28 95 32 78 40 81 51 Q62 42 49 46"
            fill="#19613a"
          />
          <path
            d="M25 20 49 48 80 27"
            fill="none"
            stroke="#74a079"
            strokeWidth="2"
          />
          <circle cx="45" cy="49" r="7" fill="#b91c1c" />
          <circle cx="57" cy="49" r="7" fill="#dc2626" />
          <circle cx="51" cy="59" r="7" fill="#a71925" />
        </g>
      )}
      {kind === "ribbon" && (
        <g>
          <path d="M26 0H53L100 47V74Z" fill="#d9aa40" />
          <path d="M36 0 100 64" stroke="#fae3a5" strokeWidth="4" />
          <path
            d="M65 24Q43 -2 39 18Q38 29 65 24Q85 -1 91 17Q94 29 65 24"
            fill="#edc364"
            stroke="#b98a28"
            strokeWidth="2"
          />
          <circle cx="65" cy="24" r="5" fill="#f7dda0" />
        </g>
      )}
      {kind === "uploadSnow" && (
        <path
          d="M0 9Q12 2 25 6T52 5T85 7T119 4T148 7T180 5T215 6T249 4T285 7T322 5T358 6T395 4T431 7T465 4T500 7T536 4T573 6T610 4T646 7T680 4T716 7T751 4T778 6T800 8V14Q785 11 774 15T747 13T719 14T693 13T665 15T636 13T607 14T578 13T550 15T520 13T490 15T461 13T432 14T403 13T374 15T345 13T316 15T287 13T258 14T229 13T200 15T171 13T142 15T113 13T84 14T55 13T26 15T0 13Z"
          fill="#f5faff"
        />
      )}
    </svg>
  );
}
