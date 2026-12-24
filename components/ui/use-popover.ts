"use client";

import { useEffect, type RefObject } from "react";

export function isInsideDialog(el: HTMLElement | null): boolean {
  return Boolean(el?.closest('[role="dialog"]'));
}

export function usePopoverListeners(
  isOpen: boolean,
  containerRef: RefObject<HTMLElement | null>,
  popoverRef: RefObject<HTMLElement | null>,
  onReposition: () => void,
  onClose: () => void,
  onKeyDown?: (e: KeyboardEvent) => void
) {
  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("scroll", onReposition, true);
    window.addEventListener("resize", onReposition);
    return () => {
      window.removeEventListener("scroll", onReposition, true);
      window.removeEventListener("resize", onReposition);
    };
  }, [isOpen, onReposition]);

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        onClose();
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      onKeyDown?.(e);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, containerRef, popoverRef, onClose, onKeyDown]);
}
