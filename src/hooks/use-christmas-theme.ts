"use client";
import { useEffect, useState } from "react";
export function isChristmasFooterDate(now: Date) {
  return now >= new Date(2026, 11, 21) && now < new Date(2026, 11, 28);
}
export function useChristmasTheme() {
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
  return active;
}
