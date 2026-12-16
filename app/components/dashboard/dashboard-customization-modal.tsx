"use client";

import { useEffect, useState } from "react";
import {
  X,
  Gear,
  DotsSixVertical,
  CaretUp,
  CaretDown,
  Eye,
  EyeSlash,
  ArrowClockwise,
  Check,
  Desktop,
  DeviceMobile,
} from "@phosphor-icons/react";
import type {
  DashboardWidgetConfig,
  DashboardWidgetId,
  DashboardWidgetHeight,
  DashboardColorKey,
} from "@/lib/dashboard/types";
import {
  DASHBOARD_COLOR_GROUPS,
  DASHBOARD_WIDGET_METADATA,
  WIDGET_WIDTH_LABELS,
  WIDGET_HEIGHT_LABELS,
  getWidgetColSpan,
  getSelectableDashboardColors,
  resolveDashboardWidgets,
} from "@/lib/dashboard/types";

export interface DashboardCustomizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  widgetConfigs?: DashboardWidgetConfig[];
  onSaveWidgets: (nextWidgets: DashboardWidgetConfig[]) => void;
  onRestoreDefaults: () => void;
  dashboardColumns: 1 | 2 | 3 | 4;
  onDashboardColumnsChange: (columns: 1 | 2 | 3 | 4) => void;
  showYourSpaces?: boolean;
  onShowYourSpacesChange?: (value: boolean) => void;
  dashboardWidgetColors?: Record<string, string>;
  onDashboardWidgetColorsChange?: (value: Record<string, string>) => void;
}

const COLOR_TARGETS: Array<{ id: DashboardColorKey; label: string; defaultColor: string }> = [
  { id: "daily_overview", label: "Today at a Glance", defaultColor: "#ffffff" },
  { id: "todays_focus", label: "Today's Focus", defaultColor: "#ffffff" },
  { id: "daily_habits", label: "Daily Habits", defaultColor: "#ffffff" },
  { id: "upcoming", label: "Upcoming", defaultColor: "#ffffff" },
  { id: "mini_calendar", label: "Calendar at a Glance", defaultColor: "#ffffff" },
  { id: "weekly_progress", label: "Weekly Progress", defaultColor: "#ffffff" },
  { id: "pomodoro", label: "Pomodoro", defaultColor: "#ffffff" },
  { id: "your_spaces_planner", label: "Your Spaces — Planner", defaultColor: "#f59a23" },
  { id: "your_spaces_progress", label: "Your Spaces — Progress", defaultColor: "#dca4eb" },
  { id: "your_spaces_habits", label: "Your Spaces — Habits", defaultColor: "#268c56" },
  { id: "your_spaces_focus", label: "Your Spaces — Focus", defaultColor: "#f46a38" },
];

export function DashboardCustomizationModal({
  isOpen,
  onClose,
  widgetConfigs,
  onSaveWidgets,
  onRestoreDefaults,
  dashboardColumns,
  onDashboardColumnsChange,
  showYourSpaces = false,
  onShowYourSpacesChange,
  dashboardWidgetColors = {},
  onDashboardWidgetColorsChange,
}: DashboardCustomizationModalProps) {
  const [activeTab, setActiveTab] = useState<"desktop" | "mobile">("desktop");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const selectableDashboardColors = getSelectableDashboardColors();

  // Close on Escape key and prevent background scroll
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    const originalOverflow = document.body.style.overflow;
    const trigger = document.activeElement;
    document.querySelector<HTMLButtonElement>(".dashboard-modal-close-btn")?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentWidgets = resolveDashboardWidgets(widgetConfigs);
  const activeDesktopWidgets = currentWidgets.filter((w) => w.visible);

  function handleToggleVisibility(id: DashboardWidgetId) {
    const next = currentWidgets.map((w) =>
      w.id === id ? { ...w, visible: !w.visible } : w
    );
    onSaveWidgets(next);
  }

  function updateWidgetColor(id: DashboardColorKey, color: string) {
    onDashboardWidgetColorsChange?.({ ...dashboardWidgetColors, [id]: color });
  }

  function resetWidgetColor(id: DashboardColorKey) {
    const next = { ...dashboardWidgetColors };
    delete next[id];
    onDashboardWidgetColorsChange?.(next);
  }

  function resetAllWidgetColors() {
    onDashboardWidgetColorsChange?.({});
  }

  function handleAddPomodoro() {
    if (currentWidgets.some((widget) => widget.id === "pomodoro")) return;
    const meta = DASHBOARD_WIDGET_METADATA.pomodoro;
    onSaveWidgets([
      ...currentWidgets,
      {
        id: "pomodoro",
        visible: true,
        colSpan: meta.recommendedCols,
        width: meta.defaultWidth,
        height: meta.defaultHeight,
        mobileVisible: true,
        mobileHeight: meta.defaultHeight,
      },
    ]);
  }

  function handleToggleMobileVisibility(id: DashboardWidgetId) {
    const next = currentWidgets.map((w) => {
      if (w.id === id) {
        const currentMobile = w.mobileVisible !== false;
        return { ...w, mobileVisible: !currentMobile };
      }
      return w;
    });
    onSaveWidgets(next);
  }

  function handleUpdateMobileHeight(id: DashboardWidgetId, mobileHeight: DashboardWidgetHeight) {
    const meta = DASHBOARD_WIDGET_METADATA[id];
    if (!meta.allowedHeights.includes(mobileHeight)) return;
    const next = currentWidgets.map((w) =>
      w.id === id ? { ...w, mobileHeight } : w
    );
    onSaveWidgets(next);
  }

  function handleMove(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentWidgets.length) return;

    const next = [...currentWidgets];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onSaveWidgets(next);
  }

  function handleDragStart(index: number, e: React.DragEvent) {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  }

  function handleDragOver(index: number, e: React.DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  }

  function handleDrop(targetIndex: number, e: React.DragEvent) {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    const next = [...currentWidgets];
    const [moved] = next.splice(draggedIndex, 1);
    next.splice(targetIndex, 0, moved);

    setDraggedIndex(null);
    setDragOverIndex(null);
    onSaveWidgets(next);
  }

  function handleDragEnd() {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  return (
    <div
      className="dashboard-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-customization-title"
    >
      <div
        className="dashboard-customization-modal neo-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="dashboard-customization-header">
          <div className="dashboard-customization-title-group">
            <span className="dashboard-customization-kicker">WIDGET ORDER & VISIBILITY</span>
            <div className="dashboard-customization-title-row">
              <span className="dashboard-customization-icon-wrap" aria-hidden="true">
                <Gear size={20} weight="bold" />
              </span>
              <h2 id="dashboard-customization-title" className="dashboard-customization-title">
                Customize Dashboard
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="dashboard-modal-close-btn"
            onClick={onClose}
            aria-label="Close dashboard customization"
            title="Close"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Tab switcher: Desktop vs Mobile */}
        <div className="dashboard-customization-tabs" role="tablist" aria-label="Device layout mode">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "desktop"}
            className={`dashboard-tab-btn ${activeTab === "desktop" ? "is-active" : ""}`}
            onClick={() => setActiveTab("desktop")}
          >
            <Desktop size={16} weight="bold" />
            <span>Desktop Layout</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "mobile"}
            className={`dashboard-tab-btn ${activeTab === "mobile" ? "is-active" : ""}`}
            onClick={() => setActiveTab("mobile")}
          >
            <DeviceMobile size={16} weight="bold" />
            <span>Mobile Layout</span>
          </button>
        </div>

        {activeTab === "desktop" ? (
          <>
            <p className="dashboard-customization-desc">
              Manage visible widgets and their order. On the dashboard, drag the edges or corner of any widget to resize it directly.
            </p>

            <div className="dashboard-modal-columns-control">
              <span>Desktop columns</span>
              <div className="dashboard-column-options" role="group" aria-label="Desktop dashboard columns">
                {[1, 2, 3, 4].map((columns) => (
                  <button
                    key={columns}
                    type="button"
                    className={dashboardColumns === columns ? "is-selected" : ""}
                    onClick={() => onDashboardColumnsChange(columns as 1 | 2 | 3 | 4)}
                    aria-pressed={dashboardColumns === columns}
                  >
                    {columns}
                  </button>
                ))}
              </div>
            </div>
            <label className="dashboard-spaces-toggle">
              <input type="checkbox" checked={showYourSpaces} onChange={(event) => onShowYourSpacesChange?.(event.target.checked)} />
              <span>Show Your Spaces</span>
            </label>

            <section className="dashboard-widget-colors" aria-labelledby="dashboard-widget-colors-title">
              <div className="dashboard-widget-colors-header">
                <div>
                  <strong id="dashboard-widget-colors-title">Widget Colors</strong>
                  <p>Customize each widget surface without changing nested status colors.</p>
                </div>
                <button type="button" className="dashboard-color-reset-all" onClick={resetAllWidgetColors} disabled={Object.keys(dashboardWidgetColors).length === 0}>
                  Reset all
                </button>
              </div>
                <div className="dashboard-color-group-legend" aria-label="Color groups">
                  {DASHBOARD_COLOR_GROUPS.map((group) => <span key={group.id}>{group.label}</span>)}
                </div>
              <div className="dashboard-widget-color-list">
                {COLOR_TARGETS.map((target) => {
                  const selected = dashboardWidgetColors[target.id] || target.defaultColor;
                  return (
                    <div className="dashboard-widget-color-row" key={target.id}>
                      <span className="dashboard-widget-color-name">{target.label}</span>
                      <div className="dashboard-color-swatches" role="radiogroup" aria-label={`${target.label} background color`}>
                        {DASHBOARD_COLOR_GROUPS.map((group) => (
                          <span className="dashboard-color-group" key={group.id} role="group" aria-label={group.label}>
                            {selectableDashboardColors.filter((color) => color.group === group.id).map((color) => (
                              <button
                                key={color.value}
                                type="button"
                                className={`dashboard-color-swatch${selected === color.value ? " is-selected" : ""}`}
                                style={{ background: color.value }}
                                onClick={() => updateWidgetColor(target.id, color.value)}
                                aria-label={`${target.label}: ${color.name}`}
                                aria-pressed={selected === color.value}
                                title={color.name}
                              />
                            ))}
                          </span>
                        ))}
                      </div>
                      <button type="button" className="dashboard-color-reset" onClick={() => resetWidgetColor(target.id)} disabled={!dashboardWidgetColors[target.id]} aria-label={`Reset ${target.label} color`}>
                        Reset
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Visual Mini-Dashboard Preview Bar */}
            <div className="dashboard-visual-preview-box">
              <div className="dashboard-visual-preview-header">
                <span>Layout Preview (12 Columns)</span>
                <span>{activeDesktopWidgets.length} Visible Widgets</span>
              </div>
              <div className={`dashboard-visual-preview-grid dashboard-preview-columns-${dashboardColumns}`}>
                {activeDesktopWidgets.map((w) => {
                  const meta = DASHBOARD_WIDGET_METADATA[w.id];
                  const colSpan = getWidgetColSpan(w);
                  return (
                    <div
                      key={w.id}
                      className={`dashboard-preview-cell cell-cols-${colSpan}`}
                      title={`${meta.name} (${colSpan} columns)`}
                    >
                      <span className="dashboard-preview-cell-name">
                        {meta.icon} {meta.name}
                      </span>
                      <span className="dashboard-preview-cell-tag">
                        {colSpan} cols
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Widget rows list */}
            <div
              className="dashboard-customization-list"
              role="list"
              aria-label="Dashboard widget configuration"
            >
              {currentWidgets.map((w, index) => {
                const meta = DASHBOARD_WIDGET_METADATA[w.id];
                const height = w.height || meta.defaultHeight;
                const colSpan = getWidgetColSpan(w);
                const isFirst = index === 0;
                const isLast = index === currentWidgets.length - 1;
                const isDragging = draggedIndex === index;
                const isDragOver = dragOverIndex === index;

                return (
                  <div
                    key={w.id}
                    className={`dashboard-customization-row ${
                      w.visible ? "is-visible" : "is-hidden"
                    } ${isDragging ? "is-dragging" : ""} ${
                      isDragOver ? "is-drag-over" : ""
                    }`}
                    draggable
                    onDragStart={(e) => handleDragStart(index, e)}
                    onDragOver={(e) => handleDragOver(index, e)}
                    onDrop={(e) => handleDrop(index, e)}
                    onDragEnd={handleDragEnd}
                    role="listitem"
                  >
                    <div className="dashboard-row-main-content">
                      {/* Left section: Drag handle, Icon, Name, Badge, Description */}
                      <div className="dashboard-row-left">
                        <span
                          className="dashboard-row-drag-handle"
                          title="Drag to reorder"
                          aria-label={`Drag to reorder ${meta.name}`}
                        >
                          <DotsSixVertical size={18} weight="bold" />
                        </span>

                        <span className="dashboard-row-icon" aria-hidden="true">
                          {meta.icon}
                        </span>

                        <div className="dashboard-row-info">
                          <div className="dashboard-row-name-row">
                            <strong className="dashboard-row-name">{meta.name}</strong>
                            {meta.badge && (
                              <span className="dashboard-row-badge">{meta.badge}</span>
                            )}
                            {meta.minWidth !== "small" && (
                              <span
                                className="dashboard-row-constraint-badge"
                                title={`Minimum width is ${WIDGET_WIDTH_LABELS[meta.minWidth].label}`}
                              >
                                Min {WIDGET_WIDTH_LABELS[meta.minWidth].short}
                              </span>
                            )}
                          </div>
                          <span className="dashboard-row-desc">{meta.description}</span>
                        </div>
                      </div>

                      {/* Right section: Reorder arrows & Visibility toggle */}
                      <div className="dashboard-row-actions">
                        <div className="dashboard-row-order-btns">
                          <button
                            type="button"
                            className="pref-order-btn"
                            onClick={() => handleMove(index, "up")}
                            disabled={isFirst}
                            aria-label={`Move ${meta.name} up`}
                            title="Move up"
                          >
                            <CaretUp size={14} weight="bold" />
                          </button>
                          <button
                            type="button"
                            className="pref-order-btn"
                            onClick={() => handleMove(index, "down")}
                            disabled={isLast}
                            aria-label={`Move ${meta.name} down`}
                            title="Move down"
                          >
                            <CaretDown size={14} weight="bold" />
                          </button>
                        </div>

                        <button
                          type="button"
                          className={`widget-visibility-btn ${
                            w.visible ? "is-active" : "is-hidden"
                          }`}
                          onClick={() => handleToggleVisibility(w.id)}
                          aria-pressed={w.visible}
                          title={w.visible ? `Hide ${meta.name}` : `Show ${meta.name}`}
                        >
                          {w.visible ? (
                            <>
                              <Eye size={15} weight="bold" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeSlash size={15} weight="bold" />
                              <span>Hidden</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Current dimension summary & drag-to-resize tip */}
                    {w.visible && (
                      <div className="dashboard-row-dimensions">
                        <span className="dashboard-dim-summary-tag">
                          Current: {colSpan} Columns {colSpan === meta.recommendedCols ? "(Recommended)" : ""} · {WIDGET_HEIGHT_LABELS[height].label}
                        </span>
                        <span className="dashboard-dim-tip-text">
                          💡 Drag edges on dashboard to resize
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {!currentWidgets.some((widget) => widget.id === "pomodoro") && (
              <button type="button" className="dashboard-add-pomodoro-btn" onClick={handleAddPomodoro}>
                🍅 Add Pomodoro Focus Timer
              </button>
            )}
          </>
        ) : (
          <>
            <p className="dashboard-customization-desc">
              On mobile phones, widgets adapt to a single-column layout. Configure widget visibility and vertical height preferences for mobile screens.
            </p>

            <div
              className="dashboard-customization-list"
              role="list"
              aria-label="Mobile widget preferences"
            >
              {currentWidgets.map((w) => {
                const meta = DASHBOARD_WIDGET_METADATA[w.id];
                const isMobileVisible = w.mobileVisible !== false;
                const mobileHeight = w.mobileHeight || w.height || meta.defaultHeight;

                return (
                  <div
                    key={w.id}
                    className={`dashboard-customization-row ${
                      isMobileVisible ? "is-visible" : "is-hidden"
                    }`}
                    role="listitem"
                  >
                    <div className="dashboard-row-main-content">
                      <div className="dashboard-row-left">
                        <span className="dashboard-row-icon" aria-hidden="true">
                          {meta.icon}
                        </span>
                        <div className="dashboard-row-info">
                          <div className="dashboard-row-name-row">
                            <strong className="dashboard-row-name">{meta.name}</strong>
                            {meta.badge && (
                              <span className="dashboard-row-badge">{meta.badge}</span>
                            )}
                          </div>
                          <span className="dashboard-row-desc">
                            {isMobileVisible ? "Visible on mobile" : "Hidden on mobile"}
                          </span>
                        </div>
                      </div>

                      <div className="dashboard-row-actions">
                        <button
                          type="button"
                          className={`widget-visibility-btn ${
                            isMobileVisible ? "is-active" : "is-hidden"
                          }`}
                          onClick={() => handleToggleMobileVisibility(w.id)}
                          aria-pressed={isMobileVisible}
                          title={isMobileVisible ? `Hide ${meta.name} on mobile` : `Show ${meta.name} on mobile`}
                        >
                          {isMobileVisible ? (
                            <>
                              <Eye size={15} weight="bold" />
                              <span>Mobile On</span>
                            </>
                          ) : (
                            <>
                              <EyeSlash size={15} weight="bold" />
                              <span>Mobile Off</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isMobileVisible && (
                      <div className="dashboard-row-dimensions">
                        <div className="dashboard-dim-group">
                          <span className="dashboard-dim-label">Mobile Height:</span>
                          <div className="dashboard-dim-pills" role="radiogroup" aria-label={`${meta.name} mobile height`}>
                            {(["compact", "standard", "tall"] as DashboardWidgetHeight[]).map((opt) => {
                              const isAllowed = meta.allowedHeights.includes(opt);
                              const isSelected = mobileHeight === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  className={`dashboard-dim-pill ${isSelected ? "is-active" : ""}`}
                                  disabled={!isAllowed}
                                  onClick={() => handleUpdateMobileHeight(w.id, opt)}
                                  title={WIDGET_HEIGHT_LABELS[opt].label}
                                  aria-pressed={isSelected}
                                >
                                  {WIDGET_HEIGHT_LABELS[opt].label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Footer actions */}
        <div className="dashboard-customization-footer">
          <button
            type="button"
            className="dashboard-restore-default-btn"
            onClick={onRestoreDefaults}
            title="Restore default widget layout and dimensions"
          >
            <ArrowClockwise size={14} weight="bold" />
            <span>Restore Default Layout</span>
          </button>

          <button
            type="button"
            className="dashboard-customization-done-btn neo-btn"
            onClick={onClose}
          >
            <Check size={16} weight="bold" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
