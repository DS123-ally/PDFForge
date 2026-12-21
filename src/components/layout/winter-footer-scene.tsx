"use client";

import { useEffect, useState } from "react";
import styles from "./winter-footer-scene.module.css";

export function isWinterSceneDate(date: Date) {
  return date.getMonth() === 11 && date.getDate() <= 27;
}

function Pine({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-5 0h10v-22H-5z" fill="#805637" />
      <path
        d="M0-82 23-48h-9L33-23H20L39-8Q0 0-39-8l19-15h-13l19-25h-9z"
        fill="#19613a"
      />
      <path
        d="m0-82-12 18q12-5 24 0zM-21-48q12-7 21-3 10-5 21 3l-7 1q-14-4-28 0zM-31-23q16-7 31-3 16-5 31 3l-11 2q-20-3-40 0z"
        fill="#f5faff"
      />
      {[
        [-9, -42],
        [11, -32],
        [-17, -17],
        [18, -12],
        [2, -59],
      ].map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r="2.5"
          fill={["#eab54c", "#dc2626", "#86b99b"][i % 3]}
          className={styles.light}
          style={{ animationDelay: `-${i * 0.8}s` }}
        />
      ))}
    </g>
  );
}

function Gift({
  x,
  y,
  gold = false,
}: {
  x: number;
  y: number;
  gold?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x="-14"
        y="-21"
        width="28"
        height="21"
        rx="2"
        fill={gold ? "#28764a" : "#b91c1c"}
      />
      <path d="M-3-21h6V0h-6z" fill="#eab54c" />
      <rect
        x="-16"
        y="-25"
        width="32"
        height="6"
        rx="2"
        fill={gold ? "#368858" : "#dc2626"}
      />
      <path
        d="M0-25c-20 0-12-14 0 0 12-14 20 0 0 0z"
        fill="none"
        stroke="#eab54c"
        strokeWidth="3"
      />
    </g>
  );
}

export function WinterFooterScene() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const now = new Date();
      setVisible(isWinterSceneDate(now));
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      timer = setTimeout(
        update,
        Math.min(60_000, Math.max(1, midnight.getTime() - now.getTime())),
      );
    }
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  if (!visible) return null;
  return (
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.scenery}>
        <svg className={styles.left} viewBox="0 0 230 110" focusable="false">
          <path d="M0 91Q37 76 87 88t94 1q28-3 49 17H0z" fill="#d6e3ea" />
          <path d="M0 96q52-15 102-2t90 1q22 2 38 13H0z" fill="#f5faff" />
          <g className={styles.extra}>
            <Pine x={43} y={94} scale={1.08} />
            <Pine x={103} y={94} scale={0.75} />
            <Gift x={139} y={98} gold />
          </g>
          <Pine x={75} y={98} scale={0.88} />
          <Gift x={103} y={101} />
        </svg>
        <svg className={styles.right} viewBox="0 0 210 110" focusable="false">
          <path d="M0 106q22-24 64-18t85-3q37-8 61 6v19H0z" fill="#d6e3ea" />
          <path d="M0 108q33-17 71-13t83-4q34-7 56 5v14H0z" fill="#f5faff" />
          <Pine x={170} y={95} scale={0.76} />
          <g stroke="#805637" strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="m76 73-22-15-5-9m44 24 20-17 7-5" />
          </g>
          <g fill="#f5faff" stroke="#a9c2d1" strokeWidth="1.5">
            <circle cx="84" cy="79" r="23" />
            <circle cx="84" cy="48" r="16" />
          </g>
          <g fill="#334155">
            <circle cx="78" cy="45" r="2" />
            <circle cx="89" cy="45" r="2" />
            <circle cx="84" cy="72" r="2.5" />
            <circle cx="84" cy="82" r="2.5" />
            <circle cx="84" cy="92" r="2.5" />
          </g>
          <path d="m84 48 14 4-14 1z" fill="#e88432" />
          <path d="M66 33h36v5H66zM72 18h24l3 15H69z" fill="#334155" />
          <path d="M70 28h28v5H70z" fill="#b91c1c" />
          <path d="M70 59q14 6 28-1l1 8q-15 6-29-1z" fill="#b91c1c" />
          <path
            d="M94 64q10 0 13 13l-7 3q-2-10-9-12z"
            fill="#dc2626"
            className={styles.scarf}
          />
          <Gift x={127} y={102} gold />
        </svg>
      </div>
    </div>
  );
}
