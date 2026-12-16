"use client";

import {
  BookOpen,
  Briefcase,
  Buildings,
  CalendarBlank,
  ChartLineUp,
  CheckSquare,
  Gear,
  House,
  Notebook,
  PiggyBank,
  Airplane,
  Smiley,
  SquaresFour,
  Student,
  Target,
  Timer,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";

export type NavigableLifeSpaceId = "dashboard" | "calendar" | "habits";

type LifeSpaceItem = {
  id: string;
  label: string;
  available: boolean;
  icon: Icon;
};

const LIFE_SPACE_ITEMS: LifeSpaceItem[] = [
  { id: "dashboard", label: "Dashboard", available: true, icon: SquaresFour },
  { id: "calendar", label: "Calendar", available: true, icon: CalendarBlank },
  { id: "wellness", label: "Wellness", available: false, icon: Smiley },
  { id: "habits", label: "Habit Tracker", available: true, icon: CheckSquare },
  { id: "focus", label: "Focus Timer", available: true, icon: Timer },
  { id: "study", label: "Study", available: false, icon: Student },
  { id: "work", label: "Work", available: false, icon: Briefcase },
  { id: "kids", label: "Kids & School", available: false, icon: UsersThree },
  { id: "family", label: "Home & Family", available: false, icon: House },
  { id: "money", label: "Money & Savings", available: false, icon: PiggyBank },
  { id: "business", label: "Business", available: false, icon: Buildings },
  { id: "content", label: "Content Studio", available: false, icon: ChartLineUp },
  { id: "bookshelf", label: "Bookshelf", available: false, icon: BookOpen },
  { id: "journal", label: "Journal", available: false, icon: Notebook },
  { id: "travel", label: "Travel Planner", available: false, icon: Airplane },
];

// Life space ids that already navigate to a real destination in this app.
const NAVIGABLE_IDS: ReadonlySet<string> = new Set<NavigableLifeSpaceId>(["dashboard", "calendar", "habits"]);

export function LifeSpacesSidebar({
  isCollapsed,
  onToggle,
  onOpenPreferences,
  activeId,
  onNavigate,
}: {
  isCollapsed: boolean;
  onToggle: () => void;
  onOpenPreferences: () => void;
  /** Which navigable life space currently matches the active app view, for sidebar active state. */
  activeId?: NavigableLifeSpaceId | null;
  /** Called when a navigable life space item is clicked (Dashboard, Calendar, Habit Tracker). */
  onNavigate?: (id: NavigableLifeSpaceId) => void;
}) {
  return (
    <aside className={`life-spaces-sidebar ${isCollapsed ? "is-collapsed" : "is-expanded"}`} aria-label="Life Spaces">
      <div className="life-spaces-header">
        <div className="life-spaces-brand" aria-hidden={isCollapsed}>
          <Target size={20} weight="fill" />
          <span>Life Spaces</span>
        </div>
        <button
          type="button"
          className="life-spaces-toggle"
          onClick={onToggle}
          aria-label={isCollapsed ? "Expand Life Spaces navigation" : "Collapse Life Spaces navigation"}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? "Expand Life Spaces navigation" : "Collapse Life Spaces navigation"}
        >
          {isCollapsed ? <Target size={16} weight="bold" /> : <X size={16} weight="bold" />}
        </button>
      </div>

      <nav className="life-spaces-nav" aria-label="Life Spaces navigation">
        {LIFE_SPACE_ITEMS.map((item) => {
          const Icon = item.icon;
          const isNavigable = item.available && NAVIGABLE_IDS.has(item.id);
          const isActive = isNavigable && activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`life-space-item ${item.available ? "is-available" : "is-coming-soon"} ${isActive ? "is-active" : ""}`}
              disabled={!item.available}
              aria-current={isActive ? "page" : undefined}
              aria-label={item.available ? item.label : `${item.label}, coming soon`}
              title={isCollapsed ? `${item.label}${item.available ? "" : " — Coming soon"}` : undefined}
              onClick={
                isNavigable ? () => onNavigate?.(item.id as NavigableLifeSpaceId) : undefined
              }
            >
              <Icon size={19} weight={item.available ? "bold" : "regular"} aria-hidden="true" />
              <span className="life-space-label">{item.label}</span>
              {!item.available && <small className="life-space-status">Soon</small>}
            </button>
          );
        })}
      </nav>
      <div className="life-spaces-sidebar-footer">
        <button
          type="button"
          className="life-space-item is-available life-spaces-preferences-item"
          onClick={onOpenPreferences}
          aria-label="Planner preferences and customization"
          title={isCollapsed ? "Planner preferences and customization" : undefined}
        >
          <Gear size={19} weight="bold" aria-hidden="true" />
          <span className="life-space-label">Preferences</span>
        </button>
      </div>
    </aside>
  );
}
