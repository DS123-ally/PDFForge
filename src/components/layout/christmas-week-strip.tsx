"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  christmasWeekMessages,
  getChristmasWeekDay,
} from "@/lib/christmas-week";
import styles from "./christmas-week-strip.module.css";

function Message({ text }: { text: string }) {
  return text.split(" • ").map((part, index) => (
    <Fragment key={part}>
      {index > 0 && <span className={styles.separator}>•</span>}
      <span>
        {part === "🎄 Christmas Week is on" ? (
          <>
            🎄 <span className={styles.highlight}>Christmas Week is on</span>
          </>
        ) : (
          part
        )}
      </span>
    </Fragment>
  ));
}

export function ChristmasWeekStrip() {
  const root = useRef<HTMLDivElement>(null);
  const [day, setDay] = useState("");
  const [metrics, setMetrics] = useState({ day: "", copies: 4, width: 0 });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      const now = new Date();
      const current = getChristmasWeekDay(now);
      document.documentElement.dataset.christmasWeek = current;
      setDay(current);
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
    if (!day) return;
    const panel = root.current?.querySelector<HTMLElement>(
      `[data-day="${day}"]`,
    );
    const viewport = panel?.querySelector<HTMLElement>(
      `[data-ticker-viewport]`,
    );
    const unit = panel?.querySelector<HTMLElement>(`[data-ticker-unit]`);
    if (!viewport || !unit) return;
    let active = true;
    function measure() {
      if (!active || !viewport || !unit) return;
      const width = unit.getBoundingClientRect().width;
      if (!width) return;
      const copies = Math.ceil(viewport.clientWidth / width) + 1;
      setMetrics((previous) =>
        previous.day === day &&
        previous.width === width &&
        previous.copies === copies
          ? previous
          : { day, copies, width },
      );
    }
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    if (!observer) window.addEventListener("resize", measure);
    // Start after fonts settle, so their metrics cannot change the loop mid-flight.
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

  return (
    <div ref={root} className={styles.strip} data-christmas-week-strip>
      {Object.entries(christmasWeekMessages).map(([date, text]) => (
        <div key={date} className={styles.panel} data-day={date}>
          <p className="sr-only">{text}</p>
          <div className={styles.viewport} data-ticker-viewport>
            <div
              className={styles.track}
              data-ready={metrics.day === date}
              aria-hidden="true"
              style={
                {
                  "--duration": `${(metrics.width * metrics.copies) / 50}s`,
                } as CSSProperties
              }
            >
              {[0, 1].map((group) => (
                <div key={group} className={styles.group}>
                  {Array.from({ length: metrics.copies }, (_, index) => (
                    <span key={index} className={styles.unit} data-ticker-unit>
                      <Message text={text} />
                      <span className={styles.separator}>✦</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
            <p className={styles.still} aria-hidden="true">
              <Message text={text} />
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
