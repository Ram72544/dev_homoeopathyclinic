"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Sparkles, X } from "lucide-react";

type ModernDatePickerProps = {
  value: string; // YYYY-MM-DD
  onChange: (date: string) => void;
  minDate?: string; // YYYY-MM-DD
  error?: string;
  compact?: boolean;
  popoverPlacement?: "bottom-left" | "top-right" | "top-left";
  placeholder?: string;
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const DAY_LABELS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function parseISODate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return null;
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDisplayDate(dateStr: string): string {
  const d = parseISODate(dateStr);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function ModernDatePicker({
  value,
  onChange,
  minDate,
  error,
  compact = false,
  popoverPlacement = "bottom-left",
  placeholder = "Select consultation date...",
}: ModernDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [portalStyle, setPortalStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width?: number;
    placeAbove: boolean;
  } | null>(null);

  const initialDate = useMemo(() => {
    return parseISODate(value) || parseISODate(minDate || "") || new Date();
  }, [value, minDate]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth()); // 0-indexed

  // Keep view in sync when value changes externally
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value) {
      const parsed = parseISODate(value);
      if (parsed) {
        setViewYear(parsed.getFullYear());
        setViewMonth(parsed.getMonth());
      }
    }
  }

  const isInsideDialog = useCallback((): boolean => {
    return Boolean(containerRef.current?.closest('[role="dialog"]'));
  }, []);

  const updatePortalPosition = useCallback(() => {
    if (!containerRef.current || isInsideDialog()) {
      setPortalStyle(null);
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const estimatedPopoverHeight = compact ? 310 : 370;
    const popoverWidth = compact
      ? Math.min(288, window.innerWidth - 16)
      : Math.min(Math.max(rect.width, 320), Math.min(350, window.innerWidth - 16));
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const preferTop = popoverPlacement === "top-left" || popoverPlacement === "top-right";
    const placeAbove =
      preferTop || (spaceBelow < estimatedPopoverHeight && spaceAbove > spaceBelow);

    let left =
      popoverPlacement === "top-right" ? rect.right - popoverWidth : rect.left;
    left = Math.max(8, Math.min(left, window.innerWidth - popoverWidth - 8));

    setPortalStyle(
      placeAbove
        ? {
            bottom: Math.max(8, window.innerHeight - rect.top + 8),
            left,
            width: popoverWidth,
            placeAbove: true,
          }
        : {
            top: Math.max(8, rect.bottom + 8),
            left,
            width: popoverWidth,
            placeAbove: false,
          }
    );
  }, [compact, isInsideDialog, popoverPlacement]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("scroll", updatePortalPosition, true);
    window.addEventListener("resize", updatePortalPosition);
    return () => {
      window.removeEventListener("scroll", updatePortalPosition, true);
      window.removeEventListener("resize", updatePortalPosition);
    };
  }, [isOpen, updatePortalPosition]);

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const minDateObj = useMemo(() => {
    if (!minDate) return today;
    const parsed = parseISODate(minDate);
    return parsed || today;
  }, [minDate, today]);

  // Navigation handlers
  const canGoPrev = useMemo(() => {
    const firstOfCurrentView = new Date(viewYear, viewMonth, 1);
    const firstOfMinDate = new Date(minDateObj.getFullYear(), minDateObj.getMonth(), 1);
    return firstOfCurrentView > firstOfMinDate;
  }, [viewYear, viewMonth, minDateObj]);

  function handlePrevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleSelectToday() {
    const todayStr = toISODate(today);
    onChange(todayStr);
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setIsOpen(false);
  }

  // Days in current view month
  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const lastDay = new Date(viewYear, viewMonth + 1, 0);
    const totalDays = lastDay.getDate();

    // 0: Sun, 1: Mon, ... 6: Sat -> convert to 0: Mon, 6: Sun
    const startingDayIndex = (firstDay.getDay() + 6) % 7;

    const days: Array<{
      dayNumber: number;
      dateStr: string;
      isCurrentMonth: boolean;
      isDisabled: boolean;
      isSunday: boolean;
      isToday: boolean;
      isSelected: boolean;
    }> = [];

    // Preceding padding days from previous month
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startingDayIndex - 1; i >= 0; i--) {
      const prevD = prevMonthLastDay - i;
      const prevDate = new Date(viewYear, viewMonth - 1, prevD);
      const iso = toISODate(prevDate);
      days.push({
        dayNumber: prevD,
        dateStr: iso,
        isCurrentMonth: false,
        isDisabled: true,
        isSunday: prevDate.getDay() === 0,
        isToday: false,
        isSelected: false,
      });
    }

    // Days of current month
    for (let d = 1; d <= totalDays; d++) {
      const dateObj = new Date(viewYear, viewMonth, d);
      const iso = toISODate(dateObj);
      const isSunday = dateObj.getDay() === 0 || dateObj.getDay() === 6;
      const isPast = dateObj < minDateObj;
      const isDisabled = isPast;
      const isTodayDate = dateObj.getTime() === today.getTime();
      const isSelected = iso === value;

      days.push({
        dayNumber: d,
        dateStr: iso,
        isCurrentMonth: true,
        isDisabled,
        isSunday,
        isToday: isTodayDate,
        isSelected,
      });
    }

    // Trailing padding days to fill 35 or 42 grid slots
    const remainingSlots = 42 - days.length;
    if (remainingSlots > 0 && remainingSlots < 7) {
      for (let nextD = 1; nextD <= remainingSlots; nextD++) {
        const nextDate = new Date(viewYear, viewMonth + 1, nextD);
        const iso = toISODate(nextDate);
        days.push({
          dayNumber: nextD,
          dateStr: iso,
          isCurrentMonth: false,
          isDisabled: true,
          isSunday: nextDate.getDay() === 0,
          isToday: false,
          isSelected: false,
        });
      }
    }

    return days;
  }, [viewYear, viewMonth, minDateObj, today, value]);

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Trigger Button Input */}
      <div className="relative w-full">
        <button
          type="button"
          onClick={() => {
            if (!isOpen) {
              updatePortalPosition();
            }
            setIsOpen((prev) => !prev);
          }}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label={value ? `Selected date: ${formatDisplayDate(value)}` : placeholder}
          className={`w-full flex items-center justify-between border bg-[#FAF8F5]/85 dark:bg-[#141A16] outline-none transition-all duration-300 cursor-pointer text-left ${
            compact
              ? "rounded-xl px-3 py-1.5 text-xs min-h-[36px]"
              : "rounded-2xl px-4 py-3.5 text-sm min-h-[48px]"
          } ${
            isOpen
              ? "border-[#0E7C7B] dark:border-[#E5C583] bg-white dark:bg-[#1C2420] ring-4 ring-[#C5A059]/10 shadow-md"
              : "border-[#E8E1D5] dark:border-[#C5A059]/30 hover:border-[#D5CCBE] dark:hover:border-[#E5C583]/60 focus:border-[#0E7C7B] dark:focus:border-[#E5C583]"
          } ${error ? "border-red-500/80" : ""}`}
        >
          <span
            className={`font-light truncate ${
              value ? (compact ? "pr-8" : "pr-9") : "pr-2"
            } ${
              value
                ? "text-[#14221B] dark:text-[#FAF8F5] font-medium"
                : "text-[#7A8A80] dark:text-[#7A8A80]"
            }`}
          >
            {value ? formatDisplayDate(value) : placeholder}
          </span>

          <div className="flex items-center gap-2 shrink-0 text-[#4A5D52] dark:text-[#E5C583]">
            <CalendarIcon className="h-4 w-4 transition-transform duration-300" />
          </div>
        </button>

        {value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            aria-label="Clear date"
            title="Clear date"
            className={`absolute top-1/2 -translate-y-1/2 p-1 rounded-full text-[#4A5D52] dark:text-[#E5C583] hover:text-red-500 transition-colors cursor-pointer ${
              compact ? "right-8" : "right-10"
            }`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Floating Modern Luxury Calendar Popover */}
      {isOpen && (() => {
        const usePortal = Boolean(portalStyle && typeof document !== "undefined");
        const dialogNode = (
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Calendar date picker"
            style={
              usePortal && portalStyle
                ? {
                    position: "fixed",
                    top: portalStyle.top,
                    bottom: portalStyle.bottom,
                    left: portalStyle.left,
                    width: portalStyle.width,
                  }
                : undefined
            }
            className={`${
              usePortal
                ? `z-[200] ${portalStyle?.placeAbove ? "origin-bottom-left" : "origin-top-left"}`
                : `absolute z-50 ${
                    popoverPlacement === "top-right"
                      ? "right-0 bottom-full mb-2 origin-bottom-right"
                      : popoverPlacement === "top-left"
                      ? "left-0 bottom-full mb-2 origin-bottom-left"
                      : "left-0 top-full mt-2.5 origin-top-left"
                  }`
            } border border-[#14221B]/15 dark:border-[#C5A059]/40 bg-[#FAF8F5]/98 dark:bg-[#0E1310]/98 shadow-[0_25px_70px_rgba(20,34,27,0.18)] dark:shadow-[0_25px_80px_rgba(0,0,0,0.85)] backdrop-blur-lg transition-all duration-150 ease-out starting:opacity-0 starting:translate-y-2 starting:scale-[0.97] ${
              compact
                ? `${usePortal ? "" : "w-[264px] sm:w-[288px]"} rounded-2xl p-3.5`
                : `${usePortal ? "" : "w-full sm:w-[350px]"} rounded-[2rem] p-5`
            }`}
          >
            {/* Header: Month / Year Navigation */}
            <div className="flex items-center justify-between pb-3.5 border-b border-[#14221B]/10 dark:border-[#C5A059]/20">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={!canGoPrev}
                aria-label="Previous Month"
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all ${
                  canGoPrev
                    ? "border-[#14221B]/15 dark:border-white/15 hover:bg-[#14221B] hover:text-[#FAF8F5] dark:hover:bg-[#E5C583] dark:hover:text-[#14221B] cursor-pointer"
                    : "border-transparent opacity-30 cursor-not-allowed text-[#7A8A80]"
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="text-center">
                <span className="font-serif text-base sm:text-lg font-normal text-[#14221B] dark:text-[#FAF8F5]">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </span>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#14221B]/15 dark:border-white/15 hover:bg-[#14221B] hover:text-[#FAF8F5] dark:hover:bg-[#E5C583] dark:hover:text-[#14221B] transition-all cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 gap-1 mt-3.5 mb-1.5 text-center">
              {DAY_LABELS.map((day, idx) => (
                <span
                  key={day}
                  className={`text-[11px] font-semibold uppercase tracking-wider py-1 ${
                    idx === 6
                      ? "text-[#C5A059] dark:text-[#E5C583]" // Sunday
                      : "text-[#7A8A80] dark:text-[#A3ACA7]"
                  }`}
                >
                  {day}
                </span>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {calendarDays.map((cell, idx) => {
                if (!cell.isCurrentMonth) {
                  return (
                    <div
                      key={`pad-${idx}`}
                      className="h-9 flex items-center justify-center text-xs text-[#7A8A80]/30 dark:text-white/10 select-none"
                    >
                      {cell.dayNumber}
                    </div>
                  );
                }

                if (cell.isDisabled) {
                  return (
                    <div
                      key={cell.dateStr}
                      className="relative h-9 flex flex-col items-center justify-center rounded-xl text-xs text-[#7A8A80]/40 dark:text-white/20 select-none cursor-not-allowed bg-black/[0.02] dark:bg-white/[0.02]"
                      title="Past date unavailable"
                    >
                      <span>{cell.dayNumber}</span>
                    </div>
                  );
                }

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => {
                      onChange(cell.dateStr);
                      setIsOpen(false);
                    }}
                    className={`relative h-9 flex flex-col items-center justify-center rounded-xl text-xs font-medium transition-all duration-200 cursor-pointer ${
                      cell.isSelected
                        ? "bg-[#14221B] dark:bg-[#18201C] text-[#FAF8F5] dark:text-[#E5C583] shadow-md shadow-[#14221B]/20 scale-[1.04] border border-[#14221B] dark:border-[#C5A059]"
                        : cell.isToday
                        ? "border border-[#C5A059] text-[#14221B] dark:text-[#FAF8F5] bg-[#C5A059]/10 hover:bg-[#C5A059]/20"
                        : "text-[#14221B] dark:text-[#FAF8F5] hover:bg-[#14221B]/8 dark:hover:bg-white/10 hover:scale-105"
                    }`}
                  >
                    <span>{cell.dayNumber}</span>
                    {cell.isSunday && (
                      <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#C5A059]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer Quick Shortcuts & Legend */}
            <div className="mt-4 pt-3 border-t border-[#14221B]/10 dark:border-[#C5A059]/20 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-3 text-[#7A8A80] dark:text-[#A3ACA7]">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C5A059]" />
                  <span>Weekend Full Day</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0E7C7B]" />
                  <span>Open All 7 Days</span>
                </span>
              </div>

              <button
                type="button"
                onClick={handleSelectToday}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14221B] dark:text-[#E5C583] hover:underline cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-[#C5A059]" />
                <span>Today</span>
              </button>
            </div>
          </div>
        );
        return usePortal ? createPortal(dialogNode, document.body) : dialogNode;
      })()}
    </div>
  );
}
