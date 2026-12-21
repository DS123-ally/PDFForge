"use client";

import { useEffect, useState, type ReactNode } from "react";
import styles from "./christmas-footer.module.css";

export function isChristmasFooterDate(now: Date) {
  return now >= new Date(2026, 11, 21) && now < new Date(2026, 11, 28);
}

/** Server and first client render are identical; only the browser checks its clock. */
export function SeasonalFooter({
  children,
  home,
}: {
  children: ReactNode;
  home: boolean;
}) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const now = new Date();
      const preview =
        new URLSearchParams(window.location.search).get("theme") ===
        "christmas";
      setActive(preview || isChristmasFooterDate(now));
      const start = new Date(2026, 11, 21).getTime();
      const end = new Date(2026, 11, 28).getTime();
      const boundary = now.getTime() < start ? start : end;
      // Also recheck clock/timezone changes; focus handles sleeping/background tabs.
      timer = setTimeout(
        update,
        Math.max(
          1,
          Math.min(
            60_000,
            boundary > now.getTime() ? boundary - now.getTime() : 60_000,
          ),
        ),
      );
    }
    update();
    window.addEventListener("focus", update);
    window.addEventListener("popstate", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("popstate", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return (
    <footer
      className={`border-border border-t bg-white ${styles.footer}`}
      data-footer={home ? "home" : undefined}
      data-christmas={active ? "true" : undefined}
    >
      {children}
      {active && (
        <div aria-hidden="true" className={styles.snow}>
          {Array.from({ length: 22 }, (_, i) => (
            <i
              key={i}
              style={{
                left: `${(i * 47) % 100}%`,
                animationDelay: `-${i * 1.7}s`,
                animationDuration: `${14 + (i % 9)}s`,
              }}
            />
          ))}
        </div>
      )}
    </footer>
  );
}

export function ChristmasWordmarkDecorations() {
  return (
    <g className={styles.decorations}>
      <path
        d="M25 16 Q365 49 720 20 T1415 18"
        fill="none"
        stroke="#607868"
        strokeWidth="2"
      />
      {Array.from({ length: 29 }, (_, i) => {
        const x = 28 + i * 49;
        const y = 18 + Math.sin(i / 4) * 9;
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M0 0v7" stroke="#607868" strokeWidth="2" />
            <ellipse
              className={styles.bulb}
              cx="0"
              cy="11"
              rx="4"
              ry="6"
              fill={["#dc2626", "#eab54c", "#239354"][i % 3]}
              style={{ animationDelay: `-${i * 0.7}s` }}
            />
          </g>
        );
      })}
      {/* Unequal snow ridges follow each glyph's top rather than a straight banner. */}
      {[
        { x: 35, w: 142 },
        { x: 201, w: 169 },
        { x: 399, w: 127 },
        { x: 552, w: 127 },
        { x: 718, w: 161 },
        { x: 914, w: 151 },
        { x: 1111, w: 157 },
        { x: 1304, w: 115 },
      ].map(({ x, w }, i) => (
        <path
          key={x}
          className={styles.cap}
          transform={`translate(${x} ${i === 4 || i === 6 ? 45 : 48}) scale(${w / 140} 1)`}
          d="M0 3 Q7 -6 19 -2 Q29 -10 43 -4 Q55 -8 69 -3 Q86 -11 101 -3 Q121 -7 140 2 L138 12 Q129 8 121 12 Q114 28 108 13 Q98 8 86 12 Q69 18 55 11 Q43 8 35 13 Q29 28 23 13 Q10 8 2 13Z"
        />
      ))}
      <g transform="translate(39 26) rotate(-13 42 22)">
        <path
          d="M4 28 Q14 -17 53 -14 Q72 -12 79 1 Q58 -8 58 28Z"
          fill="#b91c1c"
        />
        <path
          d="M16 17 Q26 -5 46 -9"
          fill="none"
          stroke="#ef4444"
          strokeWidth="4"
          opacity=".65"
        />
        <rect
          x="0"
          y="23"
          width="65"
          height="16"
          rx="8"
          fill="#fffafa"
          className={styles.hatTrim}
        />
        <circle
          cx="79"
          cy="2"
          r="10"
          fill="#fffafa"
          className={styles.hatTrim}
        />
      </g>
    </g>
  );
}
