"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export interface ModernSelectOption {
  value: string;
  label: string;
}

interface ModernSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ModernSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  compact?: boolean;
  ariaLabel?: string;
}

export function ModernSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option...",
  disabled = false,
  error,
  compact = false,
  ariaLabel,
}: ModernSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [portalStyle, setPortalStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
    placeAbove: boolean;
  } | null>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const isInsideDialog = useCallback((): boolean => {
    return Boolean(containerRef.current?.closest('[role="dialog"]'));
  }, []);

  const updatePortalPosition = useCallback(() => {
    if (!containerRef.current || isInsideDialog()) {
      setPortalStyle(null);
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const idealHeight = Math.min(options.length * 42 + 16, 280);
    const placeAbove = spaceBelow < Math.min(idealHeight, 200) && spaceAbove > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

    setPortalStyle(
      placeAbove
        ? {
            bottom: Math.max(8, window.innerHeight - rect.top + 8),
            left,
            width,
            maxHeight: Math.max(120, Math.min(280, spaceAbove)),
            placeAbove: true,
          }
        : {
            top: Math.max(8, rect.bottom + 8),
            left,
            width,
            maxHeight: Math.max(120, Math.min(280, spaceBelow)),
            placeAbove: false,
          }
    );
  }, [isInsideDialog, options.length]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("scroll", updatePortalPosition, true);
    window.addEventListener("resize", updatePortalPosition);
    return () => {
      window.removeEventListener("scroll", updatePortalPosition, true);
      window.removeEventListener("resize", updatePortalPosition);
    };
  }, [isOpen, updatePortalPosition]);

  useEffect(() => {
    if (!isOpen) return;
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
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIdx((prev) =>
          options.length === 0 ? -1 : (prev + 1) % options.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIdx((prev) =>
          options.length === 0 ? -1 : prev <= 0 ? options.length - 1 : prev - 1
        );
      } else if (e.key === "Enter" && highlightedIdx >= 0 && options[highlightedIdx]) {
        e.preventDefault();
        onChange(options[highlightedIdx].value);
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, highlightedIdx, options, onChange]);

  function toggleOpen() {
    if (disabled) return;
    if (!isOpen) {
      updatePortalPosition();
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIdx(idx >= 0 ? idx : 0);
    }
    setIsOpen((prev) => !prev);
  }

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <button
        type="button"
        onClick={toggleOpen}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel || placeholder}
        className={`w-full min-w-0 overflow-hidden flex items-center justify-between border bg-[#FAF8F5]/85 dark:bg-[#141A16] outline-none transition-all duration-300 text-left ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        } ${
          compact
            ? "rounded-xl px-3 py-1.5 text-xs min-h-[36px]"
            : "rounded-2xl pl-4 pr-3.5 py-2.5 text-sm min-h-[48px]"
        } ${
          isOpen
            ? "border-[#0E7C7B] dark:border-[#E5C583] bg-white dark:bg-[#1C2420] ring-4 ring-[#C5A059]/10 shadow-md"
            : "border-[#E8E1D5] dark:border-[#C5A059]/30 hover:border-[#D5CCBE] dark:hover:border-[#E5C583]/60 focus:border-[#0E7C7B] dark:focus:border-[#E5C583]"
        } ${error ? "border-red-500/80" : ""}`}
      >
        <span
          className={`min-w-0 flex-1 truncate pr-2 ${
            selectedOption
              ? "text-[#14221B] dark:text-[#FAF8F5] font-normal"
              : "text-[#7A8A80] dark:text-[#8E9B93] font-light"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#4A5D52] dark:text-[#E5C583] transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (() => {
        const usePortal = Boolean(portalStyle && typeof document !== "undefined");
        const listNode = (
          <div
            ref={popoverRef}
            role="listbox"
            aria-label={ariaLabel || placeholder}
            style={
              usePortal && portalStyle
                ? {
                    position: "fixed",
                    top: portalStyle.top,
                    bottom: portalStyle.bottom,
                    left: portalStyle.left,
                    width: portalStyle.width,
                    maxHeight: portalStyle.maxHeight,
                  }
                : undefined
            }
            className={`${
              usePortal
                ? `z-[200] ${portalStyle?.placeAbove ? "origin-bottom" : "origin-top"}`
                : "absolute left-0 top-full mt-2 w-full max-h-64 z-50 origin-top"
            } overflow-y-auto rounded-2xl border border-[#14221B]/15 dark:border-[#C5A059]/40 bg-[#FAF8F5]/98 dark:bg-[#0E1310]/98 p-1.5 shadow-[0_25px_70px_rgba(20,34,27,0.18)] dark:shadow-[0_25px_80px_rgba(0,0,0,0.85)] backdrop-blur-lg transition-all duration-150 ease-out starting:opacity-0 starting:scale-[0.97]`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIdx;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#14221B] dark:bg-[#1C2822] text-[#FAF8F5] dark:text-[#E5C583] font-medium border border-transparent dark:border-[#C5A059]/40"
                      : isHighlighted
                      ? "bg-[#0E7C7B]/10 dark:bg-[#C5A059]/15 text-[#14221B] dark:text-[#FAF8F5]"
                      : "text-[#14221B] dark:text-[#FAF8F5] hover:bg-[#0E7C7B]/8 dark:hover:bg-white/8 font-light"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      className="h-4 w-4 shrink-0 text-[#E5C583]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        );
        return usePortal ? createPortal(listNode, document.body) : listNode;
      })()}
    </div>
  );
}
