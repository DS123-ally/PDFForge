"use client";

import { useEffect, useState } from "react";
import { christmasWeekMessages, getChristmasWeekDay } from "@/lib/christmas-week";
import styles from "./christmas-week-strip.module.css";

export function ChristmasWeekStrip({ initialDay = "" }: { initialDay?: string }) {
  const [day, setDay] = useState(initialDay);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      const now = new Date();
      setDay(getChristmasWeekDay(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(check, Math.min(60_000, Math.max(1, midnight.getTime() - now.getTime())));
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

  const message = christmasWeekMessages[day];
  if (!message) return null;
  return (
    <div className={styles.strip} data-christmas-week-strip data-nosnippet>
      <p className={styles.message}>{message}</p>
    </div>
  );
}
