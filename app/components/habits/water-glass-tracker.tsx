"use client";

import { useId, useState } from "react";
import type { Habit } from "@/lib/habits/types";
import styles from "./water-glass-tracker.module.css";

// Rounded tumbler silhouette in a 60x100 viewBox: gently bulging sides + rounded
// bottom corners, reused for the clip-path, the stroke, and the offset shadow twin.
const GLASS_PATH =
  "M14,10 C6,34 6,66 18,86 A6,6 0 0 0 24,92 L36,92 A6,6 0 0 0 42,86 C54,66 54,34 46,10 Z";
// A wide double-crest wave, drawn once in local space and slid up/down via a CSS
// transform on its parent group — this keeps the liquid surface curved (not a flat
// rect top) through the whole fill animation instead of redrawing the path per frame.
const WAVE_PATH = "M-5,8 C10,0 20,16 30,8 C40,0 50,16 65,8 L65,150 L-5,150 Z";
const INTERIOR_TOP = 12;
const INTERIOR_BOTTOM = 90;

/**
 * Interactive animated glass tracker for "counter" habits (habit.habitType === "counter"),
 * e.g. "Drink 8 glasses of water". Clicking the glass adds one unit; a small decrease
 * control undoes one. Always renders a numeric "n/goal" label so progress is readable
 * even with prefers-reduced-motion or before any animation runs.
 */
export function WaterGlassTracker({
  habit,
  progress,
  goal,
  onChange,
  size = "sm",
  disabled = false,
}: {
  habit: Habit;
  progress: number;
  goal: number;
  onChange: (next: number) => void;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
}) {
  const clipId = `water-glass-clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const gradientId = `water-glass-gradient-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [ripples, setRipples] = useState<number[]>([]);
  const [rippleSeq] = useState(() => ({ current: 0 }));

  const clampedGoal = Math.max(1, goal);
  const clampedProgress = Math.max(0, Math.min(clampedGoal, progress));
  const percent = (clampedProgress / clampedGoal) * 100;
  const isComplete = clampedProgress >= clampedGoal;
  const unitLabel = habit.target?.trim() ? habit.target.trim() : `${clampedGoal} glasses`;

  const crestY = INTERIOR_BOTTOM - ((INTERIOR_BOTTOM - INTERIOR_TOP) * percent) / 100;
  const waveTranslateY = crestY - 8;

  const increment = () => {
    if (disabled || clampedProgress >= clampedGoal) return;
    onChange(clampedProgress + 1);
    const prefersReducedMotion =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;
    rippleSeq.current += 1;
    setRipples((prev) => [...prev, rippleSeq.current]);
  };

  const decrement = () => {
    if (disabled || clampedProgress <= 0) return;
    onChange(clampedProgress - 1);
  };

  return (
    <div className={styles.wrap} data-size={size}>
      <button
        type="button"
        className={styles.glassBtn}
        onClick={increment}
        disabled={disabled || isComplete}
        aria-label={
          isComplete
            ? `${habit.name}: goal reached, ${clampedProgress} of ${clampedGoal} ${unitLabel}`
            : `Add one to ${habit.name}. Currently ${clampedProgress} of ${clampedGoal} ${unitLabel}.`
        }
        title={`${clampedProgress}/${clampedGoal}`}
      >
        <svg viewBox="0 0 60 104" className={styles.glassSvg} aria-hidden="true">
          <defs>
            <clipPath id={clipId}>
              <path d={GLASS_PATH} />
            </clipPath>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--sky, #7cc4ff)" />
              <stop offset="100%" stopColor="var(--blue, #3b5bff)" />
            </linearGradient>
          </defs>

          {/* Signature Planorama hard offset-shadow twin, same shape as the glass body */}
          <path d={GLASS_PATH} className={styles.glassShadow} transform="translate(3.5,3.5)" />

          {/* Glass body: faint cool-tinted fill so it reads as glass even when empty */}
          <path d={GLASS_PATH} className={styles.glassBg} />

          {/* Rising liquid with a curved (non-flat) surface, clipped to the glass body.
              The clip is applied on a static wrapper so the inner group's translate
              animation can't shift which coordinate space the clip is evaluated in. */}
          <g clipPath={`url(#${clipId})`}>
            <g className={styles.waveGroup} style={{ transform: `translateY(${waveTranslateY}px)` }}>
              <path d={WAVE_PATH} fill={isComplete ? "var(--lime, #b8f04a)" : `url(#${gradientId})`} />
            </g>
          </g>

          {ripples.map((key) => (
            <circle
              key={key}
              cx="30"
              cy={crestY}
              r="6"
              clipPath={`url(#${clipId})`}
              className={styles.ripple}
              onAnimationEnd={() => setRipples((prev) => prev.filter((k) => k !== key))}
            />
          ))}

          {/* Glass shine: two soft diagonal highlights + a rim ellipse for depth */}
          <g clipPath={`url(#${clipId})`} className={styles.shine}>
            <rect x="17" y="12" width="6" height="72" rx="3" transform="rotate(-9 20 48)" />
            <rect x="26" y="12" width="2.5" height="72" rx="1.25" transform="rotate(-9 27.25 48)" />
          </g>

          <path d={GLASS_PATH} className={styles.outlinePath} />
          <ellipse cx="30" cy="10" rx="16" ry="3.4" className={styles.rim} />
        </svg>
      </button>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.decBtn}
          onClick={decrement}
          disabled={disabled || clampedProgress <= 0}
          aria-label={`Remove one from ${habit.name}`}
          title="Undo one"
        >
          −
        </button>
        <span className={styles.count}>
          {clampedProgress}/{clampedGoal}
        </span>
        {size !== "sm" && (
          <button
            type="button"
            className={styles.decBtn}
            onClick={increment}
            disabled={disabled || isComplete}
            aria-label={`Add one to ${habit.name}`}
            title="Add one"
          >
            +
          </button>
        )}
      </div>

      {isComplete && size !== "sm" && (
        <span className={styles.celebrate} role="status">
          🎉 Goal reached!
        </span>
      )}
    </div>
  );
}
