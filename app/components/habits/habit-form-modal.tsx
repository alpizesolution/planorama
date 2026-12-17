"use client";

import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import type { Habit, HabitScheduleType, HabitTrackingType } from "@/lib/habits/types";
import { HABIT_COLOR_SWATCHES } from "@/lib/habits/types";
import styles from "./habit-tracker.module.css";

const HABIT_EMOJI_SUGGESTIONS = [
  "💧", "🏃", "📚", "🧘", "💊", "🥗", "💤", "✍️",
  "🎯", "🧹", "🚶", "☀️", "🏋️", "🍎", "🧠", "🌿",
  "💻", "🎨", "🍵", "✨",
];

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type HabitFormSubmitValues = {
  name: string;
  icon?: string;
  color?: string;
  category?: string;
  description?: string;
  scheduleType: HabitScheduleType;
  customDays: number[];
  target?: string;
  reminderTime?: string;
  habitType?: HabitTrackingType;
  goalCount?: number;
};

export function HabitFormModal({
  editingHabit,
  defaultHabitType,
  existingCategories,
  onClose,
  onSubmit,
}: {
  editingHabit: Habit | null;
  /** Tracking type for a new habit (e.g. "counter" from the counter slot). Ignored when editing. */
  defaultHabitType?: HabitTrackingType;
  existingCategories: string[];
  onClose: () => void;
  onSubmit: (values: HabitFormSubmitValues) => Promise<void>;
}) {
  const [name, setName] = useState(editingHabit?.name || "");
  const [icon, setIcon] = useState(editingHabit?.icon || "✨");
  const [color, setColor] = useState(editingHabit?.color || HABIT_COLOR_SWATCHES[0].value);
  const [category, setCategory] = useState(editingHabit?.category || "");
  const [description, setDescription] = useState(editingHabit?.description || "");
  const [scheduleType, setScheduleType] = useState<HabitScheduleType>(editingHabit?.scheduleType || "everyday");
  const [customDays, setCustomDays] = useState<number[]>(editingHabit?.customDays || [1, 2, 3, 4, 5]);
  const [target, setTarget] = useState(editingHabit?.target || "");
  const [reminderTime, setReminderTime] = useState(editingHabit?.reminderTime || "");
  const habitType: HabitTrackingType | undefined = editingHabit ? editingHabit.habitType : defaultHabitType;
  const isCounter = habitType === "counter";
  const [goalCount, setGoalCount] = useState(String(editingHabit?.goalCount ?? 8));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Habit name is required.");
      return;
    }
    if (scheduleType === "custom" && customDays.length === 0) {
      setError("Select at least one day for a custom schedule.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({
        name: trimmed,
        icon: icon.trim() || undefined,
        color: color || undefined,
        category: category.trim() || undefined,
        description: description.trim() || undefined,
        scheduleType,
        customDays: scheduleType === "custom" ? customDays : [0, 1, 2, 3, 4, 5, 6],
        target: target.trim() || undefined,
        reminderTime: reminderTime.trim() || undefined,
        habitType,
        goalCount: isCounter ? Math.max(1, Math.round(Number(goalCount) || 8)) : undefined,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save habit.");
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="modal-card habit-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={editingHabit ? "Edit habit" : "Create new habit"}
      >
        <div className="modal-header">
          <h3>{editingHabit ? "Edit Habit" : isCounter ? "New Count Habit" : "New Habit"}</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="habit-form">
          <label className="habit-form-label">
            Habit name <span className="req">*</span>
            <input
              type="text"
              required
              autoFocus
              maxLength={120}
              placeholder={isCounter && !editingHabit ? "e.g. Take 3 vitamins" : "e.g. Drink 8 glasses of water"}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="habit-form-input"
            />
          </label>

          <div className="habit-form-group">
            <span className="habit-form-label">Emoji / Icon</span>
            <div className="habit-emoji-picker-row">
              <div className="habit-selected-emoji-preview">{icon || "✨"}</div>
              <div className="habit-emoji-buttons-scroll">
                {HABIT_EMOJI_SUGGESTIONS.map((emoji) => (
                  <button
                    type="button"
                    key={emoji}
                    className={`habit-emoji-opt-btn ${icon === emoji ? "selected" : ""}`}
                    onClick={() => setIcon(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="habit-form-group">
            <span className="habit-form-label">Color</span>
            <div className={styles.colorSwatchRow}>
              {HABIT_COLOR_SWATCHES.map((swatch) => (
                <button
                  type="button"
                  key={swatch.value}
                  className={styles.colorSwatchBtn}
                  data-selected={color === swatch.value || undefined}
                  style={{ background: swatch.value }}
                  aria-label={`${swatch.name} color`}
                  aria-pressed={color === swatch.value}
                  onClick={() => setColor(swatch.value)}
                />
              ))}
            </div>
          </div>

          <label className="habit-form-label">
            Category (optional)
            <input
              type="text"
              maxLength={60}
              list="habit-category-suggestions"
              placeholder="e.g. Health, Learning, Mindfulness"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="habit-form-input"
            />
            <datalist id="habit-category-suggestions">
              {existingCategories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="habit-form-label">
            Description (optional)
            <input
              type="text"
              maxLength={300}
              placeholder="Brief note or why it matters to you..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="habit-form-input"
            />
          </label>

          <div className="habit-form-group">
            <span className="habit-form-label">Schedule</span>
            <div className="habit-schedule-selector">
              {(["everyday", "weekdays", "weekends", "custom"] as HabitScheduleType[]).map((opt) => (
                <button
                  type="button"
                  key={opt}
                  className={`schedule-opt-btn ${scheduleType === opt ? "selected" : ""}`}
                  onClick={() => setScheduleType(opt)}
                >
                  {opt === "everyday" ? "Every Day" : opt === "weekdays" ? "Weekdays" : opt === "weekends" ? "Weekends" : "Custom"}
                </button>
              ))}
            </div>

            {scheduleType === "custom" && (
              <div className="custom-days-picker">
                {WEEKDAY_NAMES.map((name_, dayIdx) => {
                  const isChecked = customDays.includes(dayIdx);
                  return (
                    <button
                      type="button"
                      key={name_}
                      className={`custom-day-btn ${isChecked ? "active" : ""}`}
                      onClick={() =>
                        setCustomDays((prev) =>
                          prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort((a, b) => a - b)
                        )
                      }
                    >
                      {name_}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className="habit-form-label">
            Daily target or unit (optional)
            <input
              type="text"
              maxLength={60}
              placeholder="e.g. 8 glasses, 30 mins, 10 pages"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="habit-form-input"
            />
          </label>

          {isCounter && (
            <label className="habit-form-label">
              Daily goal count
              <input
                type="number"
                min={1}
                max={999}
                step={1}
                value={goalCount}
                onChange={(e) => setGoalCount(e.target.value)}
                className="habit-form-input"
                aria-describedby="habit-goal-count-hint"
              />
              <span id="habit-goal-count-hint" className={styles.habitCardMeta}>
                This habit tracks a daily count (e.g. glasses of water). It&apos;s marked complete once the count reaches this goal.
              </span>
            </label>
          )}

          <label className="habit-form-label">
            Reminder time (optional)
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="habit-form-input time-input"
            />
          </label>

          {error && <p className="habit-form-error">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="habit-cancel-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={submitting || !name.trim()} className="habit-submit-btn">
              {submitting ? "Saving..." : editingHabit ? "Save Changes" : "Create Habit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
