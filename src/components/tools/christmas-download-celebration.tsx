"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import styles from "./christmas-download-celebration.module.css";

export function isChristmasDownloadDate(date: Date) {
  return date.getMonth() === 11 && date.getDate() >= 21 && date.getDate() <= 27;
}

/** Pass a stable successful output identity, or null while idle, processing or failed. */
export function ChristmasDownloadCelebration({
  children,
  result = true,
  browserOnly = false,
  fullWidth = false,
}: {
  children: ReactNode;
  result?: unknown;
  browserOnly?: boolean;
  fullWidth?: boolean;
}) {
  const [seasonal, setSeasonal] = useState(false);
  const [burst, setBurst] = useState(0);
  const seen = useRef(new Set<unknown>());
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      const now = new Date();
      setSeasonal(isChristmasDownloadDate(now));
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      timer = setTimeout(
        check,
        Math.min(60_000, midnight.getTime() - now.getTime()),
      );
    }
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  useEffect(() => {
    if (!result || !seasonal || seen.current.has(result)) return;
    function celebrate() {
      if (seen.current.has(result)) return;
      seen.current.add(result);
      setBurst((n) => n + 1);
    }
    // Processing can finish below the viewport. Preserve the one-time burst
    // until the visitor can actually see the download control.
    if (!anchor.current || typeof IntersectionObserver === "undefined") {
      celebrate();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          celebrate();
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, [result, seasonal]);

  return (
    <div
      className={styles.wrapper}
      style={fullWidth ? { width: "100%" } : undefined}
    >
      <div ref={anchor} className={styles.anchor}>
        {children}
        {seasonal && !!result && burst > 0 && (
          <svg
            key={burst}
            className={styles.stars}
            viewBox="0 0 200 180"
            aria-hidden="true"
            focusable="false"
          >
            {Array.from({ length: 20 }, (_, i) => {
              const angle = (i / 20) * Math.PI * 2;
              const distance = 48 + (i % 3) * 12;
              return (
                <path
                  key={i}
                  d="M0-5 1.5-1.6 5-1.5 2.3 1 3 4.5 0 2.7-3 4.5-2.3 1-5-1.5-1.5-1.6Z"
                  className={styles.star}
                  style={
                    {
                      "--x": `${Math.cos(angle) * distance}px`,
                      "--y": `${Math.sin(angle) * distance}px`,
                      "--spin": `${i % 2 ? 110 : -90}deg`,
                    } as CSSProperties
                  }
                />
              );
            })}
          </svg>
        )}
      </div>
      {seasonal && !!result && (
        <p className={styles.message} role="status">
          <span>Wrapped and ready! 🎁</span>
          {browserOnly && <span>Your file never left your device.</span>}
        </p>
      )}
    </div>
  );
}
