"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  PenTool,
  Eraser,
  Undo2,
  Trash2,
  Maximize2,
  Minimize2,
  AlignJustify,
  Hand,
} from "lucide-react";

interface FreeformPencilPadProps {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 600;
const MAX_UNDO_STEPS = 25;

const INK_COLORS = [
  { id: "charcoal", label: "Ink Black", hex: "#14221B" },
  { id: "teal", label: "Clinical Teal", hex: "#0E7C7B" },
  { id: "blue", label: "Royal Blue", hex: "#1D4ED8" },
  { id: "crimson", label: "Crimson", hex: "#DC2626" },
] as const;

const STROKE_SIZES = [
  { id: "fine", label: "Fine", width: 2.5 },
  { id: "medium", label: "Medium", width: 4.5 },
  { id: "bold", label: "Bold", width: 7.5 },
] as const;

interface Point {
  x: number;
  y: number;
  pressure: number;
}

/**
 * Interactive HTML5 Canvas consultation pad built for Apple Pencil, stylus, mouse, and touch.
 * Exports compact transparent PNG data URLs to overlay cleanly on ruled clinical paper.
 */
export function FreeformPencilPad({
  value,
  onChange,
  isExpanded = false,
  onToggleExpand,
}: FreeformPencilPadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastPointRef = useRef<Point | null>(null);
  const lastMidPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const hasDrawnRef = useRef(Boolean(value));
  const lastEmittedValueRef = useRef<string | undefined>(undefined);

  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [strokeSize, setStrokeSize] = useState<number>(STROKE_SIZES[0].width);
  const [pencilOnly, setPencilOnly] = useState(false);
  const [showRuledLines, setShowRuledLines] = useState(true);
  const [canUndo, setCanUndo] = useState(false);
  const [hasContent, setHasContent] = useState(Boolean(value));
  const [detectedPen, setDetectedPen] = useState(false);

  // Sync external value onto canvas (skipping values emitted by this pad itself)
  useEffect(() => {
    if (value === lastEmittedValueRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    undoStackRef.current = [];
    hasDrawnRef.current = Boolean(value);

    if (!value) return;

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.drawImage(img, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      hasDrawnRef.current = true;
      setHasContent(true);
      setCanUndo(false);
    };
    img.src = value;

    return () => {
      cancelled = true;
    };
  }, [value]);

  const pushUndoSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const snapshot = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const stack = undoStackRef.current;
    stack.push(snapshot);
    if (stack.length > MAX_UNDO_STEPS) {
      stack.shift();
    }
    setCanUndo(true);
  }, []);

  const exportCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!hasDrawnRef.current) {
      lastEmittedValueRef.current = undefined;
      onChange(undefined);
      return;
    }
    const dataUrl = canvas.toDataURL("image/png");
    lastEmittedValueRef.current = dataUrl;
    onChange(dataUrl);
  }, [onChange]);

  const toCanvasPoint = useCallback((clientX: number, clientY: number, pressure: number): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
      pressure: pressure > 0 ? pressure : 0.5,
    };
  }, []);

  const drawSegment = useCallback(
    (from: Point, midFrom: { x: number; y: number }, to: Point, pointerType: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const midTo = {
        x: (from.x + to.x) / 2,
        y: (from.y + to.y) / 2,
      };

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.lineWidth = Math.max(18, strokeSize * 4);
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = inkColor;
        const pressureScale =
          pointerType === "pen" ? 0.65 + Math.min(1, to.pressure) * 0.7 : 1;
        ctx.lineWidth = strokeSize * pressureScale;
      }

      ctx.beginPath();
      ctx.moveTo(midFrom.x, midFrom.y);
      ctx.quadraticCurveTo(from.x, from.y, midTo.x, midTo.y);
      ctx.stroke();
      ctx.restore();

      lastMidPointRef.current = midTo;
    },
    [inkColor, strokeSize, tool]
  );

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.pointerType === "pen" && !detectedPen) {
      setDetectedPen(true);
    }
    if (pencilOnly && e.pointerType === "touch") {
      // Palm rejection: ignore finger/palm touch so page/modal can still scroll
      return;
    }

    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    pushUndoSnapshot();

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }

    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;

    const pt = toCanvasPoint(e.clientX, e.clientY, e.pressure);
    lastPointRef.current = pt;
    lastMidPointRef.current = { x: pt.x, y: pt.y };

    // Draw initial dot for taps/periods
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.save();
      ctx.fillStyle = inkColor;
      if (tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(9, strokeSize * 2), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalCompositeOperation = "source-over";
        const r = (strokeSize * (e.pointerType === "pen" ? 0.75 + pt.pressure * 0.5 : 1)) / 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (tool === "pen") {
      hasDrawnRef.current = true;
      setHasContent(true);
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    if (pencilOnly && e.pointerType === "touch") return;

    e.preventDefault();

    const nativeEvent = e.nativeEvent;
    const coalesced =
      typeof nativeEvent.getCoalescedEvents === "function"
        ? nativeEvent.getCoalescedEvents()
        : [nativeEvent];

    const events = coalesced.length > 0 ? coalesced : [nativeEvent];
    for (const ev of events) {
      const nextPt = toCanvasPoint(ev.clientX, ev.clientY, ev.pressure);
      const prevPt = lastPointRef.current;
      const midPrev = lastMidPointRef.current;
      if (prevPt && midPrev) {
        drawSegment(prevPt, midPrev, nextPt, e.pointerType);
      }
      lastPointRef.current = nextPt;
    }

    if (tool === "pen") {
      hasDrawnRef.current = true;
      setHasContent(true);
    }
  }

  function finishStroke(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    lastPointRef.current = null;
    lastMidPointRef.current = null;

    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }

    exportCanvas();
  }

  function handleUndo() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prev = undoStackRef.current.pop();
    if (!prev) return;

    ctx.putImageData(prev, 0, 0);
    setCanUndo(undoStackRef.current.length > 0);

    // Check whether any non-transparent pixel remains
    const pixels = prev.data;
    let nonEmpty = false;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] !== 0) {
        nonEmpty = true;
        break;
      }
    }
    hasDrawnRef.current = nonEmpty;
    setHasContent(nonEmpty);
    exportCanvas();
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (hasDrawnRef.current) {
      pushUndoSnapshot();
    }
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    hasDrawnRef.current = false;
    setHasContent(false);
    lastEmittedValueRef.current = undefined;
    onChange(undefined);
  }

  return (
    <div className="rounded-2xl border border-[#C5A059]/35 bg-[#FAF8F5] dark:bg-[#090D0B] overflow-hidden shadow-sm">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#E8E1D5] dark:border-white/10 bg-white/80 dark:bg-[#0D1411]">
        {/* Left: Pen / Eraser + Colors + Sizes */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pen vs Eraser */}
          <div className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/10 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]">
            <button
              type="button"
              onClick={() => setTool("pen")}
              aria-pressed={tool === "pen"}
              aria-label="Pen tool"
              className={`min-h-8 min-w-8 px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                tool === "pen"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B]"
              }`}
            >
              <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pen</span>
            </button>
            <button
              type="button"
              onClick={() => setTool("eraser")}
              aria-pressed={tool === "eraser"}
              aria-label="Eraser tool"
              className={`min-h-8 min-w-8 px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                tool === "eraser"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B]"
              }`}
            >
              <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Erase</span>
            </button>
          </div>

          {/* Ink Colors */}
          <div className="flex items-center gap-1 px-1.5 border-l border-[#E8E1D5] dark:border-white/10">
            {INK_COLORS.map((c) => {
              const selected = tool === "pen" && inkColor === c.hex;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setInkColor(c.hex);
                    setTool("pen");
                  }}
                  aria-label={`${c.label} ink`}
                  aria-pressed={selected}
                  className={`min-h-8 min-w-8 flex items-center justify-center rounded-lg transition-transform cursor-pointer ${
                    selected
                      ? "ring-2 ring-[#C5A059] bg-black/5 dark:bg-white/10 scale-105"
                      : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-black/20"
                    style={{ backgroundColor: c.hex }}
                  />
                </button>
              );
            })}
          </div>

          {/* Stroke Width */}
          <div className="flex items-center gap-1 pl-1.5 border-l border-[#E8E1D5] dark:border-white/10">
            {STROKE_SIZES.map((s) => {
              const selected = strokeSize === s.width;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStrokeSize(s.width)}
                  aria-label={`${s.label} stroke`}
                  aria-pressed={selected}
                  className={`min-h-8 min-w-8 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? "bg-[#0E7C7B] text-white"
                      : "text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Palm Rejection, Ruled Lines, Undo, Clear, Expand */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPencilOnly((v) => !v)}
            aria-pressed={pencilOnly}
            aria-label="Apple Pencil only mode (palm rejection)"
            className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
              pencilOnly
                ? "bg-[#C5A059]/20 border-[#C5A059] text-[#967531] dark:text-[#E5C583]"
                : "border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
            }`}
          >
            <Hand className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pencilOnly ? "Pencil Only" : "Pen + Touch"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRuledLines((v) => !v)}
            aria-pressed={showRuledLines}
            aria-label="Toggle ruled lines"
            className={`min-h-8 min-w-8 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              showRuledLines
                ? "border-[#C5A059]/50 bg-[#C5A059]/10 text-[#14221B] dark:text-[#FAF8F5]"
                : "border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7]"
            }`}
          >
            <AlignJustify className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo last stroke"
            className="min-h-8 min-w-8 px-2 py-1 rounded-lg border border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] disabled:opacity-35 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={!hasContent}
            aria-label="Clear handwritten pad"
            className="min-h-8 min-w-8 px-2 py-1 rounded-lg border border-[#E8E1D5] dark:border-white/10 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-35 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Clear</span>
          </button>

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-pressed={isExpanded}
              aria-label={isExpanded ? "Collapse freeform pad" : "Expand freeform pad"}
              className="min-h-8 min-w-8 px-2 py-1 rounded-lg border border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] transition-colors cursor-pointer"
            >
              {isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Ruled Clinical Paper Surface + Canvas */}
      <div
        className="relative w-full aspect-[2/1] bg-[#FFFDF9] select-none"
        style={
          showRuledLines
            ? {
                backgroundImage:
                  "linear-gradient(90deg, transparent 44px, rgba(220, 38, 38, 0.16) 44px, rgba(220, 38, 38, 0.16) 45px, transparent 45px), repeating-linear-gradient(transparent, transparent 31px, rgba(197, 160, 89, 0.22) 31px, rgba(197, 160, 89, 0.22) 32px)",
              }
            : undefined
        }
      >
        {!hasContent && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <p className="text-xs sm:text-sm font-medium text-[#5C6B62]/65">
              Write freely with Apple Pencil, stylus, mouse, or touch
            </p>
            <p className="text-[11px] text-[#5C6B62]/50 mt-0.5">
              {pencilOnly
                ? "Palm rejection ON — only Apple Pencil / mouse draws; fingers scroll safely"
                : "Tip: Tap \"Pencil Only\" above when resting your palm on iPad"}
            </p>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          aria-label="Freeform Apple Pencil consultation pad"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          style={{ touchAction: pencilOnly ? "pan-y" : "none" }}
          className="w-full h-full block cursor-crosshair"
        />
      </div>

      {/* Subtle status bar */}
      <div className="px-3 py-1.5 border-t border-[#E8E1D5] dark:border-white/10 bg-white/60 dark:bg-[#0D1411] flex items-center justify-between text-[10px] text-[#5C6B62] dark:text-[#A3ACA7]">
        <span>
          {detectedPen
            ? "Apple Pencil pressure active"
            : "Supports Apple Pencil pressure & palm rejection"}
        </span>
        <span>{hasContent ? "Handwritten note attached" : "Blank sheet"}</span>
      </div>
    </div>
  );
}
