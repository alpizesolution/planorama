"use client";
import { CalendarBlank, ChartLineUp, Target, Timer } from "@phosphor-icons/react";
import type { CSSProperties } from "react";

export const YOUR_SPACES = [
  ["planner", "MY PLANNER", "Organize your day", "space-planner", CalendarBlank],
  ["progress", "MY PROGRESS", "Celebrate your wins", "space-progress", ChartLineUp],
  ["habits", "MY HABITS", "Build your momentum", "space-habits", Target],
  ["focus", "FOCUS ZONE", "Stay in your flow", "space-focus", Timer],
] as const;

export function YourSpacesSection({ onPlanner, onWidget, colors = {} }: { onPlanner: () => void; onWidget: (id: string) => void; colors?: Record<string, string> }) {
  return <section className="your-spaces" aria-labelledby="your-spaces-title">
    <div className="your-spaces-heading"><span aria-hidden="true">✦</span><h2 id="your-spaces-title">YOUR SPACES</h2><span aria-hidden="true">✦</span></div>
    <div className="your-spaces-grid">
      {YOUR_SPACES.map(([id, title, description, className, Icon]) => <button key={id} type="button" className={`your-space-tile ${className}`} style={colors[`your_spaces_${id}`] ? { background: colors[`your_spaces_${id}`] } as CSSProperties : undefined} onClick={id === "planner" ? onPlanner : () => onWidget(id)} aria-label={`${title}: ${description}`}>
        <Icon size={34} weight="fill" aria-hidden="true" /><strong>{title}</strong><span>{description}</span><i aria-hidden="true">↗</i>
      </button>)}
    </div>
  </section>;
}
