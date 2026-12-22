"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  christmasWeekMessages,
  getChristmasWeekDay,
} from "@/lib/christmas-week";
import styles from "./christmas-week-strip.module.css";

export function ChristmasWeekStrip({
  initialDay = "",
}: {
  initialDay?: string;
}) {
  const [day, setDay] = useState(initialDay);
  const root = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({ day: "", copies: 4, width: 0 });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      const now = new Date();
      setDay(getChristmasWeekDay(now));
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      timer = setTimeout(
        check,
        Math.min(60_000, Math.max(1, midnight.getTime() - now.getTime())),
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
    const viewport = root.current;
    const unit = viewport?.querySelector<HTMLElement>("[data-ticker-unit]");
    if (!viewport || !unit) return;
    let active = true;
    function measure() {
      if (!active || !viewport || !unit) return;
      const width = unit.getBoundingClientRect().width;
      if (!width) return;
      const copies = Math.ceil(viewport.clientWidth / width) + 1;
      setMetrics((previous) =>
        previous.day === day &&
        previous.copies === copies &&
        previous.width === width
          ? previous
          : { day, copies, width },
      );
    }
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    if (!observer) window.addEventListener("resize", measure);
    void (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (!active) return;
      measure();
      observer?.observe(viewport);
      observer?.observe(unit);
    });
    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", measure);
    };
  }, [day]);

  const message = christmasWeekMessages[day];
  if (!message) return null;
  return (
    <div
      ref={root}
      className={styles.strip}
      data-christmas-week-strip
      data-nosnippet
    >
      <p className={styles.message}>{message}</p>
      <div
        className={styles.track}
        aria-hidden="true"
        data-ready={metrics.day === day}
        style={
          {
            "--duration": `${(metrics.width * metrics.copies) / 50}s`,
          } as CSSProperties
        }
      >
        {[0, 1].map((group) => (
          <div className={styles.group} key={group}>
            {Array.from({ length: metrics.copies }, (_, index) => (
              <span className={styles.unit} data-ticker-unit key={index}>
                {message}
                <span className={styles.separator}>✦</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
