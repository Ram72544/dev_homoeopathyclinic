"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  useCallback,
} from "react";
import {
  PenTool,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Maximize2,
  Minimize2,
  Grip,
  Hand,
  ZoomIn,
  ZoomOut,
  Move,
  LocateFixed,
  Feather,
  Loader2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
} from "lucide-react";
import type { HandwrittenPage } from "@/lib/patient-types";

export interface ExtractedHandwritingFields {
  patientName?: string;
  phone?: string;
  age?: string;
  diagnosis?: string;
  chiefComplaints?: string;
  prescription?: string;
}

export interface FreeformPencilPadHandle {
  flushExport: () => {
    imageDataUrl?: string;
    strokesJson?: string;
    pages?: HandwrittenPage[];
  };
}

interface FreeformPencilPadProps {
  value?: string;
  strokesValue?: string;
  pagesValue?: HandwrittenPage[];
  onChange: (
    dataUrl: string | undefined,
    strokesJson?: string,
    pages?: HandwrittenPage[]
  ) => void;
  onExtractedFields?: (fields: ExtractedHandwritingFields) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  fullHeight?: boolean;
}

interface VectorStroke {
  c: string;
  w: number;
  e?: boolean;
  cu?: boolean; // clean cursive smoothing + nib dynamics
  pts: number[]; // flat [x, y, pressure, ...]
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

interface ScrollThumbMetrics {
  hLeftPct: number;
  hWidthPct: number;
  vTopPct: number;
  vHeightPct: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface PinchState {
  startDist: number;
  startZoom: number;
  lastMidX: number;
  lastMidY: number;
}

interface UndoSnapshot {
  strokes: VectorStroke[];
  legacyImage: HTMLImageElement | null;
}

interface PageCanvasState {
  strokes: VectorStroke[];
  legacyImage: HTMLImageElement | null;
  undoStack: UndoSnapshot[];
  redoStack: UndoSnapshot[];
  cachedImageDataUrl?: string;
  cachedStrokesJson?: string;
  dirty: boolean;
}

function createEmptyPageState(): PageCanvasState {
  return {
    strokes: [],
    legacyImage: null,
    undoStack: [],
    redoStack: [],
    dirty: false,
  };
}

function encodeCanvasCompact(canvas: HTMLCanvasElement): string {
  const webpUrl = canvas.toDataURL("image/webp", 0.86);
  if (webpUrl.startsWith("data:image/webp")) {
    return webpUrl;
  }
  return canvas.toDataURL("image/png");
}

function renderPageStateToImageDataUrl(page: PageCanvasState): {
  imageDataUrl?: string;
  strokesJson?: string;
} {
  const bounds = computeContentBounds(page.strokes, page.legacyImage);
  if (!bounds) {
    return { imageDataUrl: undefined, strokesJson: undefined };
  }

  const pad = 48;
  const cropX = bounds.minX - pad;
  const cropY = bounds.minY - pad;
  const rawW = Math.max(400, bounds.maxX - bounds.minX + pad * 2);
  const rawH = Math.max(240, bounds.maxY - bounds.minY + pad * 2);

  // Per-page crisp clinical resolution (no multi-page vertical blur)
  const maxWidth = 1600;
  const maxHeight = 2200;
  const scale = Math.min(2, maxWidth / rawW, maxHeight / rawH);

  const offscreen = document.createElement("canvas");
  offscreen.width = Math.max(1, Math.round(rawW * scale));
  offscreen.height = Math.max(1, Math.round(rawH * scale));
  const oCtx = offscreen.getContext("2d");
  if (!oCtx) {
    return {
      imageDataUrl: page.cachedImageDataUrl,
      strokesJson: page.strokes.length > 0 ? JSON.stringify(page.strokes) : undefined,
    };
  }

  oCtx.scale(scale, scale);
  oCtx.translate(-cropX, -cropY);
  if (page.legacyImage) {
    oCtx.drawImage(page.legacyImage, 0, 0);
  }
  for (const s of page.strokes) {
    drawVectorStroke(oCtx, s);
  }

  const imageDataUrl = encodeCanvasCompact(offscreen);
  const strokesJson = page.strokes.length > 0 ? JSON.stringify(page.strokes) : undefined;
  return { imageDataUrl, strokesJson };
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const MIN_ZOOM = 0.01; // 1%
const MAX_ZOOM = 100; // 10000%
const MAX_UNDO_STEPS = 40;
const BASE_WORLD_MIN_X = -600;
const BASE_WORLD_MAX_X = 1800;
const BASE_WORLD_MIN_Y = -400;
const BASE_WORLD_MAX_Y = 1600;

const INK_COLORS = [
  { id: "charcoal", label: "Ink Black", hex: "#14221B" },
  { id: "teal", label: "Clinical Teal", hex: "#0E7C7B" },
  { id: "blue", label: "Royal Blue", hex: "#1D4ED8" },
  { id: "crimson", label: "Crimson", hex: "#DC2626" },
] as const;

const STROKE_SIZES = [
  { id: "fine", label: "Fine", width: 3 },
  { id: "medium", label: "Medium", width: 6 },
  { id: "bold", label: "Bold", width: 11 },
] as const;

const PALISADE_FONT_STYLE = {
  family: "CursivePalisade",
  fontSize: 70,
  lineHeight: 102,
  padX: 74,
  padY: 64,
} as const;

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function formatZoomLabel(z: number): string {
  const pct = z * 100;
  if (pct >= 10) return `${Math.round(pct)}%`;
  return `${pct.toFixed(1)}%`;
}

function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getTouchMetrics(t1: React.Touch | Touch, t2: React.Touch | Touch) {
  const dx = t2.clientX - t1.clientX;
  const dy = t2.clientY - t1.clientY;
  return {
    dist: Math.max(16, Math.hypot(dx, dy)),
    midX: (t1.clientX + t2.clientX) / 2,
    midY: (t1.clientY + t2.clientY) / 2,
  };
}

function beautifyCursivePoints(pts: number[]): number[] {
  const count = pts.length / 3;
  if (count <= 3) return pts;

  let cur = [...pts];
  for (let pass = 0; pass < 3; pass++) {
    const next = [...cur];
    for (let i = 1; i < count - 1; i++) {
      const idx = i * 3;
      const prevIdx = idx - 3;
      const nextIdx = idx + 3;
      next[idx] = 0.22 * cur[prevIdx] + 0.56 * cur[idx] + 0.22 * cur[nextIdx];
      next[idx + 1] =
        0.22 * cur[prevIdx + 1] + 0.56 * cur[idx + 1] + 0.22 * cur[nextIdx + 1];
      next[idx + 2] =
        0.25 * cur[prevIdx + 2] + 0.5 * cur[idx + 2] + 0.25 * cur[nextIdx + 2];
    }
    cur = next;
  }

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    cur[idx] = roundCoord(cur[idx]);
    cur[idx + 1] = roundCoord(cur[idx + 1]);
    cur[idx + 2] = round2(cur[idx + 2]);
  }
  return cur;
}

function drawVectorStroke(ctx: CanvasRenderingContext2D, stroke: VectorStroke) {
  const pts = stroke.pts;
  if (pts.length < 3) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (stroke.e) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "rgba(0,0,0,1)";
    ctx.fillStyle = "rgba(0,0,0,1)";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = stroke.c;
    ctx.fillStyle = stroke.c;
  }

  if (pts.length === 3) {
    const p = pts[2] || 0.5;
    const width = stroke.e ? stroke.w : stroke.w * (0.65 + p * 0.7);
    ctx.beginPath();
    ctx.arc(pts[0], pts[1], width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const totalPts = pts.length / 3;
  const useCursiveNib = Boolean(stroke.cu && !stroke.e && totalPts >= 4);

  let prevMidX = pts[0];
  let prevMidY = pts[1];

  for (let i = 3; i < pts.length; i += 3) {
    const segIdx = i / 3;
    const x1 = pts[i - 3];
    const y1 = pts[i - 2];
    const x2 = pts[i];
    const y2 = pts[i + 1];
    const p2 = pts[i + 2] || 0.5;

    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;

    if (stroke.e) {
      ctx.lineWidth = stroke.w;
    } else if (useCursiveNib) {
      const dy = y2 - y1;
      const ds = Math.hypot(x2 - x1, dy) || 1;
      const nibFlow = 0.92 + (dy / ds) * 0.22; // fuller downstrokes, finer upstrokes
      const startTaper = segIdx <= 2 ? 0.65 + (segIdx / 2) * 0.35 : 1;
      const remain = totalPts - 1 - segIdx;
      const endTaper = remain <= 3 ? 0.42 + (remain / 3) * 0.58 : 1;
      const pressureFactor = 0.72 + Math.min(1, p2) * 0.56;
      ctx.lineWidth = Math.max(0.01, stroke.w * pressureFactor * nibFlow * startTaper * endTaper);
    } else {
      ctx.lineWidth = stroke.w * (0.65 + Math.min(1, p2) * 0.7);
    }

    ctx.beginPath();
    ctx.moveTo(prevMidX, prevMidY);
    ctx.quadraticCurveTo(x1, y1, midX, midY);
    ctx.stroke();

    prevMidX = midX;
    prevMidY = midY;
  }

  const lastIdx = pts.length - 3;
  if (useCursiveNib) {
    ctx.lineWidth = Math.max(0.01, stroke.w * 0.42);
  }
  ctx.beginPath();
  ctx.moveTo(prevMidX, prevMidY);
  ctx.lineTo(pts[lastIdx], pts[lastIdx + 1]);
  ctx.stroke();

  ctx.restore();
}

function computeContentBounds(
  strokes: VectorStroke[],
  legacyImg: HTMLImageElement | null
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of strokes) {
    if (s.e) continue;
    const halfW = s.w;
    for (let i = 0; i < s.pts.length; i += 3) {
      const x = s.pts[i];
      const y = s.pts[i + 1];
      if (x - halfW < minX) minX = x - halfW;
      if (x + halfW > maxX) maxX = x + halfW;
      if (y - halfW < minY) minY = y - halfW;
      if (y + halfW > maxY) maxY = y + halfW;
    }
  }

  if (legacyImg) {
    minX = Math.min(minX, 0);
    minY = Math.min(minY, 0);
    maxX = Math.max(maxX, legacyImg.width || 1200);
    maxY = Math.max(maxY, legacyImg.height || 600);
  }

  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/**
 * Infinite-zoom, scrollable vector notepad for stylus, mouse, and touch.
 */
export const FreeformPencilPad = forwardRef<
  FreeformPencilPadHandle,
  FreeformPencilPadProps
>(function FreeformPencilPad({
  value,
  strokesValue,
  pagesValue,
  onChange,
  onExtractedFields,
  isExpanded = false,
  onToggleExpand,
  fullHeight = false,
}, ref) {
  const viewportId = useId();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cameraRef = useRef<CameraState>({ x: 0, y: 0, zoom: 1 });
  const viewportSizeRef = useRef<{ width: number; height: number }>({
    width: 640,
    height: 360,
  });

  const pagesRef = useRef<PageCanvasState[]>([createEmptyPageState()]);
  const currentPageIdxRef = useRef<number>(0);

  const strokesRef = useRef<VectorStroke[]>([]);
  const activeStrokeRef = useRef<VectorStroke | null>(null);
  const undoStackRef = useRef<UndoSnapshot[]>([]);
  const redoStackRef = useRef<UndoSnapshot[]>([]);
  const legacyImageRef = useRef<HTMLImageElement | null>(null);
  const idleExportTimerRef = useRef<number | null>(null);
  const idleCallbackRef = useRef<number | null>(null);

  const isDrawingRef = useRef(false);
  const isPanningRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string>("");
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    camX: number;
    camY: number;
  } | null>(null);
  const pinchRef = useRef<PinchState | null>(null);

  const lastEmittedPngRef = useRef<string | undefined>(undefined);
  const lastEmittedStrokesRef = useRef<string | undefined>(undefined);
  const lastEmittedPagesSigRef = useRef<string | undefined>(undefined);
  const rafDrawRef = useRef<number | null>(null);
  const pencilOnlyRef = useRef(false);
  const userOverrodeTouchModeRef = useRef(false);
  const cursiveModeRef = useRef(true);

  const [tool, setTool] = useState<"pen" | "eraser" | "pan">("pen");
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [strokeSize, setStrokeSize] = useState<number>(STROKE_SIZES[1].width);
  const [cursiveMode, setCursiveMode] = useState(true);
  const [pencilOnly, setPencilOnly] = useState(false);
  const [showDotGrid, setShowDotGrid] = useState(true);
  const [zoomLabel, setZoomLabel] = useState("100%");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [pageCount, setPageCount] = useState(1);
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [hasContent, setHasContent] = useState(
    Boolean(value || strokesValue || (pagesValue && pagesValue.length > 0))
  );
  const [isCleaningWriting, setIsCleaningWriting] = useState(false);
  const [cleanError, setCleanError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [detectedPen, setDetectedPen] = useState(false);
  const [scrollMetrics, setScrollMetrics] = useState<ScrollThumbMetrics>({
    hLeftPct: 20,
    hWidthPct: 30,
    vTopPct: 18,
    vHeightPct: 25,
    minX: BASE_WORLD_MIN_X,
    maxX: BASE_WORLD_MAX_X,
    minY: BASE_WORLD_MIN_Y,
    maxY: BASE_WORLD_MAX_Y,
  });

  const showDotGridRef = useRef(showDotGrid);
  useEffect(() => {
    showDotGridRef.current = showDotGrid;
  }, [showDotGrid]);

  const computeScrollMetrics = useCallback((): ScrollThumbMetrics => {
    const cam = cameraRef.current;
    const { width: viewW, height: viewH } = viewportSizeRef.current;
    const viewWorldW = viewW / cam.zoom;
    const viewWorldH = viewH / cam.zoom;

    const content = computeContentBounds(strokesRef.current, legacyImageRef.current);

    let minX = Math.min(BASE_WORLD_MIN_X, cam.x - viewWorldW * 0.25);
    let maxX = Math.max(BASE_WORLD_MAX_X, cam.x + viewWorldW * 1.25);
    let minY = Math.min(BASE_WORLD_MIN_Y, cam.y - viewWorldH * 0.25);
    let maxY = Math.max(BASE_WORLD_MAX_Y, cam.y + viewWorldH * 1.25);

    if (content) {
      minX = Math.min(minX, content.minX - 400);
      maxX = Math.max(maxX, content.maxX + 400);
      minY = Math.min(minY, content.minY - 400);
      maxY = Math.max(maxY, content.maxY + 400);
    }

    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);

    const rawHWidth = (viewWorldW / spanX) * 100;
    const hWidthPct = Math.min(100, Math.max(10, rawHWidth));
    const hScrollRange = Math.max(0.001, spanX - viewWorldW);
    const hRatio = Math.min(1, Math.max(0, (cam.x - minX) / hScrollRange));
    const hLeftPct = hRatio * (100 - hWidthPct);

    const rawVHeight = (viewWorldH / spanY) * 100;
    const vHeightPct = Math.min(100, Math.max(10, rawVHeight));
    const vScrollRange = Math.max(0.001, spanY - viewWorldH);
    const vRatio = Math.min(1, Math.max(0, (cam.y - minY) / vScrollRange));
    const vTopPct = vRatio * (100 - vHeightPct);

    return {
      hLeftPct,
      hWidthPct,
      vTopPct,
      vHeightPct,
      minX,
      maxX,
      minY,
      maxY,
    };
  }, []);

  const renderFrame = useCallback(() => {
    const bgCanvas = bgCanvasRef.current;
    const fgCanvas = canvasRef.current;
    if (!bgCanvas || !fgCanvas) return;

    const { width: viewW, height: viewH } = viewportSizeRef.current;
    if (viewW <= 0 || viewH <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.round(viewW * dpr);
    const pixelH = Math.round(viewH * dpr);

    if (bgCanvas.width !== pixelW || bgCanvas.height !== pixelH) {
      bgCanvas.width = pixelW;
      bgCanvas.height = pixelH;
    }
    if (fgCanvas.width !== pixelW || fgCanvas.height !== pixelH) {
      fgCanvas.width = pixelW;
      fgCanvas.height = pixelH;
    }

    const cam = cameraRef.current;

    // 1. Render adaptive infinite paper background
    const bgCtx = bgCanvas.getContext("2d");
    if (bgCtx) {
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.fillStyle = "#FFFDF9";
      bgCtx.fillRect(0, 0, viewW, viewH);

      if (showDotGridRef.current) {
        let step = 32;
        while (step * cam.zoom < 20) step *= 2;
        while (step * cam.zoom > 64) step /= 2;

        const worldLeft = cam.x;
        const worldTop = cam.y;
        const worldRight = cam.x + viewW / cam.zoom;
        const worldBottom = cam.y + viewH / cam.zoom;

        const firstX = Math.floor(worldLeft / step) * step;
        const firstY = Math.floor(worldTop / step) * step;
        const dotRadius = 1.25;

        bgCtx.fillStyle = "rgba(148, 138, 120, 0.42)";
        bgCtx.beginPath();
        for (let wx = firstX; wx <= worldRight; wx += step) {
          const sx = (wx - cam.x) * cam.zoom;
          for (let wy = firstY; wy <= worldBottom; wy += step) {
            const sy = (wy - cam.y) * cam.zoom;
            bgCtx.moveTo(sx + dotRadius, sy);
            bgCtx.arc(sx, sy, dotRadius, 0, Math.PI * 2);
          }
        }
        bgCtx.fill();
      }
    }

    // 2. Render vector strokes on transparent foreground layer
    const ctx = fgCanvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, viewW, viewH);

      ctx.save();
      ctx.translate(-cam.x * cam.zoom, -cam.y * cam.zoom);
      ctx.scale(cam.zoom, cam.zoom);

      if (legacyImageRef.current) {
        ctx.drawImage(legacyImageRef.current, 0, 0);
      }

      for (const stroke of strokesRef.current) {
        drawVectorStroke(ctx, stroke);
      }
      if (activeStrokeRef.current) {
        drawVectorStroke(ctx, activeStrokeRef.current);
      }
      ctx.restore();
    }
  }, []);

  const scheduleRender = useCallback(
    (syncUi = false) => {
      if (rafDrawRef.current !== null) {
        cancelAnimationFrame(rafDrawRef.current);
      }
      rafDrawRef.current = requestAnimationFrame(() => {
        rafDrawRef.current = null;
        renderFrame();
        if (syncUi) {
          setZoomLabel(formatZoomLabel(cameraRef.current.zoom));
          setScrollMetrics(computeScrollMetrics());
        }
      });
    },
    [computeScrollMetrics, renderFrame]
  );

  // Re-render when dot grid toggle changes
  useEffect(() => {
    scheduleRender(false);
  }, [showDotGrid, scheduleRender]);

  // Measure viewport on mount / resize / expand toggle
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        viewportSizeRef.current = {
          width: el.clientWidth,
          height: el.clientHeight,
        };
        scheduleRender(true);
      }
    };
    updateSize();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isExpanded, scheduleRender]);

  const syncActiveRefsToPage = useCallback(() => {
    const idx = currentPageIdxRef.current;
    const page = pagesRef.current[idx];
    if (!page) return;
    page.strokes = strokesRef.current;
    page.legacyImage = legacyImageRef.current;
    page.undoStack = undoStackRef.current;
    page.redoStack = redoStackRef.current;
  }, []);

  const loadPageIntoActiveRefs = useCallback((idx: number) => {
    const page = pagesRef.current[idx] || createEmptyPageState();
    currentPageIdxRef.current = idx;
    strokesRef.current = page.strokes;
    legacyImageRef.current = page.legacyImage;
    undoStackRef.current = page.undoStack;
    redoStackRef.current = page.redoStack;
    setCurrentPageIdx(idx);
    setCanUndo(page.undoStack.length > 0);
    setCanRedo(page.redoStack.length > 0);
  }, []);

  const refreshAnyContentState = useCallback(() => {
    syncActiveRefsToPage();
    const anyContent = pagesRef.current.some(
      (p) => p.strokes.length > 0 || Boolean(p.legacyImage) || Boolean(p.cachedImageDataUrl)
    );
    setHasContent(anyContent);
    return anyContent;
  }, [syncActiveRefsToPage]);

  const flushExportAllPages = useCallback((): {
    imageDataUrl?: string;
    strokesJson?: string;
    pages?: HandwrittenPage[];
  } => {
    if (idleExportTimerRef.current !== null) {
      window.clearTimeout(idleExportTimerRef.current);
      idleExportTimerRef.current = null;
    }
    if (
      idleCallbackRef.current !== null &&
      typeof window !== "undefined" &&
      "cancelIdleCallback" in window
    ) {
      (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(
        idleCallbackRef.current
      );
      idleCallbackRef.current = null;
    }

    syncActiveRefsToPage();

    const exportedPages: HandwrittenPage[] = [];
    for (let i = 0; i < pagesRef.current.length; i++) {
      const p = pagesRef.current[i];
      if (p.dirty || (!p.cachedImageDataUrl && (p.strokes.length > 0 || p.legacyImage))) {
        const rendered = renderPageStateToImageDataUrl(p);
        p.cachedImageDataUrl = rendered.imageDataUrl;
        p.cachedStrokesJson = rendered.strokesJson;
        p.dirty = false;
      } else if (!p.dirty && p.strokes.length === 0 && !p.legacyImage) {
        p.cachedImageDataUrl = undefined;
        p.cachedStrokesJson = undefined;
      }
      if (p.cachedImageDataUrl || p.cachedStrokesJson) {
        exportedPages.push({
          pageIndex: exportedPages.length,
          imageDataUrl: p.cachedImageDataUrl,
          strokesJson: p.cachedStrokesJson,
        });
      }
    }

    if (exportedPages.length === 0) {
      lastEmittedPngRef.current = undefined;
      lastEmittedStrokesRef.current = undefined;
      lastEmittedPagesSigRef.current = "";
      setHasContent(false);
      onChange(undefined, undefined, undefined);
      return { imageDataUrl: undefined, strokesJson: undefined, pages: undefined };
    }

    const firstImg = exportedPages.find((p) => p.imageDataUrl)?.imageDataUrl;
    const strokesPayload =
      exportedPages.length === 1
        ? exportedPages[0].strokesJson
        : JSON.stringify({
            format: "multipage-v1",
            pages: exportedPages.map((pg) => ({
              pageIndex: pg.pageIndex,
              strokesJson: pg.strokesJson,
              imageDataUrl: pg.strokesJson ? undefined : pg.imageDataUrl,
            })),
          });
    const sig = exportedPages
      .map((p) => `${p.pageIndex}:${p.imageDataUrl?.length || 0}:${p.strokesJson?.length || 0}`)
      .join("|");

    lastEmittedPngRef.current = firstImg;
    lastEmittedStrokesRef.current = strokesPayload;
    lastEmittedPagesSigRef.current = sig;
    setHasContent(true);
    onChange(firstImg, strokesPayload, exportedPages);
    return {
      imageDataUrl: firstImg,
      strokesJson: strokesPayload,
      pages: exportedPages,
    };
  }, [onChange, syncActiveRefsToPage]);

  useImperativeHandle(
    ref,
    () => ({
      flushExport: flushExportAllPages,
    }),
    [flushExportAllPages]
  );

  const scheduleAsyncExport = useCallback(() => {
    const page = pagesRef.current[currentPageIdxRef.current];
    if (page) {
      page.dirty = true;
    }
    refreshAnyContentState();

    // Immediately emit lightweight vector/dirty state so form unsaved tracking works at 0 ms,
    // while deferring expensive canvas rasterization (WebP/PNG) to idle time.
    if (idleExportTimerRef.current !== null) {
      window.clearTimeout(idleExportTimerRef.current);
    }
    if (
      idleCallbackRef.current !== null &&
      typeof window !== "undefined" &&
      "cancelIdleCallback" in window
    ) {
      (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(
        idleExportTimerRef.current || idleCallbackRef.current
      );
      idleCallbackRef.current = null;
    }

    idleExportTimerRef.current = window.setTimeout(() => {
      idleExportTimerRef.current = null;
      const win = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === "function") {
        idleCallbackRef.current = win.requestIdleCallback(
          () => {
            idleCallbackRef.current = null;
            flushExportAllPages();
          },
          { timeout: 600 }
        );
      } else {
        flushExportAllPages();
      }
    }, 320);
  }, [flushExportAllPages, refreshAnyContentState]);

  useEffect(() => {
    return () => {
      if (idleExportTimerRef.current !== null) {
        window.clearTimeout(idleExportTimerRef.current);
      }
      if (
        idleCallbackRef.current !== null &&
        typeof window !== "undefined" &&
        "cancelIdleCallback" in window
      ) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(
          idleCallbackRef.current
        );
      }
    };
  }, []);

  // Load initial external pages, strokes, or legacy PNG image
  useEffect(() => {
    const incomingPagesSig = pagesValue
      ? pagesValue
          .map((p) => `${p.pageIndex}:${p.imageDataUrl?.length || 0}:${p.strokesJson?.length || 0}`)
          .join("|")
      : "";
    if (
      value === lastEmittedPngRef.current &&
      strokesValue === lastEmittedStrokesRef.current &&
      (!pagesValue || incomingPagesSig === lastEmittedPagesSigRef.current)
    ) {
      return;
    }

    let cancelled = false;

    async function hydrateExternal() {
      const nextPages: PageCanvasState[] = [];

      if (pagesValue && pagesValue.length > 0) {
        for (const pg of pagesValue) {
          const pageState = createEmptyPageState();
          pageState.cachedImageDataUrl = pg.imageDataUrl;
          pageState.cachedStrokesJson = pg.strokesJson;
          if (pg.strokesJson) {
            try {
              const parsed = JSON.parse(pg.strokesJson) as VectorStroke[];
              if (Array.isArray(parsed)) {
                pageState.strokes = parsed;
              }
            } catch {
              // fallback to image below
            }
          }
          if (pageState.strokes.length === 0 && pg.imageDataUrl) {
            pageState.legacyImage = await loadImageElement(pg.imageDataUrl);
          }
          nextPages.push(pageState);
        }
      } else if (strokesValue) {
        try {
          const parsed = JSON.parse(strokesValue) as
            | VectorStroke[]
            | {
                format?: string;
                pages?: Array<{
                  pageIndex?: number;
                  strokesJson?: string;
                  imageDataUrl?: string;
                }>;
              };
          if (Array.isArray(parsed)) {
            const pageState = createEmptyPageState();
            pageState.strokes = parsed;
            pageState.cachedImageDataUrl = value;
            pageState.cachedStrokesJson = strokesValue;
            nextPages.push(pageState);
          } else if (
            parsed &&
            typeof parsed === "object" &&
            Array.isArray(parsed.pages) &&
            parsed.pages.length > 0
          ) {
            for (const pg of parsed.pages) {
              const pageState = createEmptyPageState();
              pageState.cachedStrokesJson = pg.strokesJson;
              pageState.cachedImageDataUrl = pg.imageDataUrl;
              if (pg.strokesJson) {
                try {
                  const arr = JSON.parse(pg.strokesJson) as VectorStroke[];
                  if (Array.isArray(arr)) pageState.strokes = arr;
                } catch {
                  // Ignore malformed page strokes
                }
              }
              if (pageState.strokes.length === 0 && pg.imageDataUrl) {
                pageState.legacyImage = await loadImageElement(pg.imageDataUrl);
              }
              nextPages.push(pageState);
            }
          }
        } catch {
          // Fallback to PNG load below
        }
      }

      if (nextPages.length === 0 && value) {
        const img = await loadImageElement(value);
        if (img) {
          const pageState = createEmptyPageState();
          pageState.legacyImage = img;
          pageState.cachedImageDataUrl = value;
          nextPages.push(pageState);
        }
      }

      if (cancelled) return;
      if (nextPages.length === 0) {
        nextPages.push(createEmptyPageState());
      }

      pagesRef.current = nextPages;
      setPageCount(nextPages.length);
      loadPageIntoActiveRefs(0);
      setHasContent(
        nextPages.some((p) => p.strokes.length > 0 || Boolean(p.legacyImage))
      );
      scheduleRender(true);
    }

    hydrateExternal();
    return () => {
      cancelled = true;
    };
  }, [value, strokesValue, pagesValue, loadPageIntoActiveRefs, scheduleRender]);

  const exportNote = useCallback(() => {
    flushExportAllPages();
  }, [flushExportAllPages]);

  // Wheel scroll + trackpad pinch / Ctrl+Wheel zoom
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = cameraRef.current;

      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;

        const clampedDeltaY = Math.max(-60, Math.min(60, e.deltaY));
        const factor = Math.exp(-clampedDeltaY * 0.006);
        const nextZoom = clampZoom(cam.zoom * factor);
        if (nextZoom === cam.zoom) return;

        const worldX = cam.x + sx / cam.zoom;
        const worldY = cam.y + sy / cam.zoom;
        cameraRef.current = {
          x: worldX - sx / nextZoom,
          y: worldY - sy / nextZoom,
          zoom: nextZoom,
        };
      } else {
        cameraRef.current = {
          ...cam,
          x: cam.x + e.deltaX / cam.zoom,
          y: cam.y + e.deltaY / cam.zoom,
        };
      }

      scheduleRender(true);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [scheduleRender]);

  function screenToWorld(clientX: number, clientY: number) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const cam = cameraRef.current;
    return {
      x: cam.x + (clientX - rect.left) / cam.zoom,
      y: cam.y + (clientY - rect.top) / cam.zoom,
    };
  }

  function pushUndo() {
    const strokesCopy = strokesRef.current.map((s) => ({
      ...s,
      pts: [...s.pts],
    }));
    undoStackRef.current.push({
      strokes: strokesCopy,
      legacyImage: legacyImageRef.current,
    });
    if (undoStackRef.current.length > MAX_UNDO_STEPS) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }

  function cancelActiveTouchStroke() {
    if (!isDrawingRef.current || activePointerTypeRef.current !== "touch") return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    const prev = undoStackRef.current.pop();
    if (prev) {
      strokesRef.current = prev.strokes;
      legacyImageRef.current = prev.legacyImage;
      setCanUndo(undoStackRef.current.length > 0);
    }
    scheduleRender(false);
  }

  function getNonStylusTouches(touches: React.TouchList) {
    const result: React.Touch[] = [];
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i] as React.Touch & { touchType?: string };
      if (t.touchType !== "stylus") {
        result.push(t);
      }
    }
    return result;
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    // Never pinch-zoom from accidental palm touches while actively writing with stylus
    if (isDrawingRef.current && activePointerTypeRef.current === "pen") return;

    const fingerTouches = getNonStylusTouches(e.touches);
    if (fingerTouches.length === 2) {
      e.preventDefault();
      cancelActiveTouchStroke();
      isPanningRef.current = false;
      const { dist, midX, midY } = getTouchMetrics(fingerTouches[0], fingerTouches[1]);
      pinchRef.current = {
        startDist: dist,
        startZoom: cameraRef.current.zoom,
        lastMidX: midX,
        lastMidY: midY,
      };
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (isDrawingRef.current && activePointerTypeRef.current === "pen") return;

    const fingerTouches = getNonStylusTouches(e.touches);
    if (fingerTouches.length === 2 && pinchRef.current) {
      e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const { dist, midX, midY } = getTouchMetrics(fingerTouches[0], fingerTouches[1]);

      const cam = cameraRef.current;
      const nextZoom = clampZoom(
        pinchRef.current.startZoom * (dist / pinchRef.current.startDist)
      );

      const prevSx = pinchRef.current.lastMidX - rect.left;
      const prevSy = pinchRef.current.lastMidY - rect.top;
      const worldMidX = cam.x + prevSx / cam.zoom;
      const worldMidY = cam.y + prevSy / cam.zoom;

      const curSx = midX - rect.left;
      const curSy = midY - rect.top;

      cameraRef.current = {
        x: worldMidX - curSx / nextZoom,
        y: worldMidY - curSy / nextZoom,
        zoom: nextZoom,
      };

      pinchRef.current.lastMidX = midX;
      pinchRef.current.lastMidY = midY;
      scheduleRender(true);
    }
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (pinchRef.current) return;

    if (e.pointerType === "pen") {
      if (!detectedPen) setDetectedPen(true);
      // Automatically turn on palm rejection when a tablet stylus is used
      if (!pencilOnlyRef.current && !userOverrodeTouchModeRef.current) {
        pencilOnlyRef.current = true;
        setPencilOnly(true);
      }
    }

    const shouldPan =
      tool === "pan" || (pencilOnlyRef.current && e.pointerType === "touch");

    if (shouldPan) {
      e.preventDefault();
      isPanningRef.current = true;
      activePointerIdRef.current = e.pointerId;
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
      };
      try {
        canvasRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      return;
    }

    e.preventDefault();
    pushUndo();

    try {
      canvasRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;

    const cam = cameraRef.current;
    const { x, y } = screenToWorld(e.clientX, e.clientY);
    const p = e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5;

    // Match selected screen thickness across all zoom levels (1% to 10000%)
    const worldStrokeWidth =
      tool === "eraser"
        ? Math.max(20, strokeSize * 4) / cam.zoom
        : strokeSize / cam.zoom;

    activeStrokeRef.current = {
      c: inkColor,
      w: Math.max(0.01, Math.round(worldStrokeWidth * 1000) / 1000),
      e: tool === "eraser" ? true : undefined,
      cu: tool === "pen" && cursiveModeRef.current ? true : undefined,
      pts: [roundCoord(x), roundCoord(y), round2(p)],
    };

    if (tool === "pen") {
      setHasContent(true);
    }
    scheduleRender(false);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (pinchRef.current) return;

    if (isPanningRef.current && activePointerIdRef.current === e.pointerId) {
      const start = panStartRef.current;
      if (!start) return;
      e.preventDefault();
      const zoom = cameraRef.current.zoom;
      cameraRef.current = {
        ...cameraRef.current,
        x: start.camX - (e.clientX - start.clientX) / zoom,
        y: start.camY - (e.clientY - start.clientY) / zoom,
      };
      scheduleRender(true);
      return;
    }

    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    if (!activeStrokeRef.current) return;

    e.preventDefault();

    const nativeEvent = e.nativeEvent;
    const coalesced =
      typeof nativeEvent.getCoalescedEvents === "function"
        ? nativeEvent.getCoalescedEvents()
        : [nativeEvent];
    const events = coalesced.length > 0 ? coalesced : [nativeEvent];

    const zoom = cameraRef.current.zoom;
    const pts = activeStrokeRef.current.pts;
    for (const ev of events) {
      const { x, y } = screenToWorld(ev.clientX, ev.clientY);
      const rx = roundCoord(x);
      const ry = roundCoord(y);
      const lastX = pts[pts.length - 3];
      const lastY = pts[pts.length - 2];
      if (Math.hypot((rx - lastX) * zoom, (ry - lastY) * zoom) >= 1.2) {
        const p = e.pointerType === "pen" && ev.pressure > 0 ? ev.pressure : 0.5;
        pts.push(rx, ry, round2(p));
      }
    }

    scheduleRender(false);
  }

  function finishPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (isPanningRef.current && activePointerIdRef.current === e.pointerId) {
      isPanningRef.current = false;
      activePointerIdRef.current = null;
      panStartRef.current = null;
      try {
        canvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      scheduleRender(true);
      return;
    }

    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = "";

    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (activeStrokeRef.current) {
      if (activeStrokeRef.current.cu) {
        activeStrokeRef.current.pts = beautifyCursivePoints(
          activeStrokeRef.current.pts
        );
      }
      strokesRef.current.push(activeStrokeRef.current);
      activeStrokeRef.current = null;
    }

    scheduleRender(true);
    scheduleAsyncExport();
  }

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push({
      strokes: strokesRef.current.map((s) => ({ ...s, pts: [...s.pts] })),
      legacyImage: legacyImageRef.current,
    });
    strokesRef.current = prev.strokes;
    legacyImageRef.current = prev.legacyImage;
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
    scheduleRender(true);
    scheduleAsyncExport();
  }, [scheduleAsyncExport, scheduleRender]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push({
      strokes: strokesRef.current.map((s) => ({ ...s, pts: [...s.pts] })),
      legacyImage: legacyImageRef.current,
    });
    strokesRef.current = next.strokes;
    legacyImageRef.current = next.legacyImage;
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
    scheduleRender(true);
    scheduleAsyncExport();
  }, [scheduleAsyncExport, scheduleRender]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  function handleSelectPage(nextIdx: number) {
    if (
      nextIdx === currentPageIdxRef.current ||
      nextIdx < 0 ||
      nextIdx >= pagesRef.current.length
    ) {
      return;
    }
    setConfirmClear(false);
    syncActiveRefsToPage();
    const curPage = pagesRef.current[currentPageIdxRef.current];
    if (curPage && curPage.dirty) {
      const rendered = renderPageStateToImageDataUrl(curPage);
      curPage.cachedImageDataUrl = rendered.imageDataUrl;
      curPage.cachedStrokesJson = rendered.strokesJson;
      curPage.dirty = false;
    }
    loadPageIntoActiveRefs(nextIdx);
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
    scheduleRender(true);
    scheduleAsyncExport();
  }

  function handleAddPage() {
    setConfirmClear(false);
    syncActiveRefsToPage();
    const curPage = pagesRef.current[currentPageIdxRef.current];
    if (curPage && curPage.dirty) {
      const rendered = renderPageStateToImageDataUrl(curPage);
      curPage.cachedImageDataUrl = rendered.imageDataUrl;
      curPage.cachedStrokesJson = rendered.strokesJson;
      curPage.dirty = false;
    }
    const newPage = createEmptyPageState();
    pagesRef.current.push(newPage);
    const nextIdx = pagesRef.current.length - 1;
    setPageCount(pagesRef.current.length);
    loadPageIntoActiveRefs(nextIdx);
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
    scheduleRender(true);
    flushExportAllPages();
  }

  function handleDeleteCurrentPage() {
    setConfirmClear(false);
    if (pagesRef.current.length <= 1) return;
    const idx = currentPageIdxRef.current;
    const cur = pagesRef.current[idx];
    const hasPageInk =
      strokesRef.current.length > 0 ||
      Boolean(legacyImageRef.current) ||
      Boolean(cur?.cachedImageDataUrl);
    if (hasPageInk) return;
    pagesRef.current.splice(idx, 1);
    const nextIdx = Math.max(0, Math.min(idx, pagesRef.current.length - 1));
    setPageCount(pagesRef.current.length);
    loadPageIntoActiveRefs(nextIdx);
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
    scheduleRender(true);
    flushExportAllPages();
  }

  function handleClear() {
    setConfirmClear(false);
    if (strokesRef.current.length > 0 || legacyImageRef.current) {
      pushUndo();
    }
    strokesRef.current = [];
    legacyImageRef.current = null;
    const curPage = pagesRef.current[currentPageIdxRef.current];
    if (curPage) {
      curPage.strokes = [];
      curPage.legacyImage = null;
      curPage.cachedImageDataUrl = undefined;
      curPage.cachedStrokesJson = undefined;
      curPage.dirty = false;
    }
    setCleanError(null);
    scheduleRender(true);
    flushExportAllPages();
  }

  async function renderCleanCursiveImage(
    lines: string[],
    inkHex: string
  ): Promise<HTMLImageElement> {
    const style = PALISADE_FONT_STYLE;

    if (typeof document !== "undefined" && document.fonts) {
      try {
        await document.fonts.load(`${style.fontSize}px "${style.family}"`);
        await document.fonts.ready;
      } catch {
        // Proceed with fallback stack if font loader throws
      }
    }

    const { fontSize, lineHeight, padX, padY } = style;
    const canvasWidth = 1280;
    const maxLineWidth = canvasWidth - padX * 2;
    const fontSpec = `${fontSize}px "${style.family}", "Brush Script MT", cursive`;

    const measureCanvas = document.createElement("canvas");
    const mCtx = measureCanvas.getContext("2d");
    const wrappedLines: string[] = [];

    for (const rawLine of lines) {
      const words = rawLine.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      if (!mCtx) {
        wrappedLines.push(words.join(" "));
        continue;
      }
      mCtx.font = fontSpec;
      let current = "";
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (current && mCtx.measureText(candidate).width > maxLineWidth) {
          wrappedLines.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      if (current) wrappedLines.push(current);
    }

    const finalLines = wrappedLines.length > 0 ? wrappedLines : lines;
    const totalHeight = Math.max(
      320,
      padY * 2 + finalLines.length * lineHeight + 24
    );

    const out = document.createElement("canvas");
    out.width = canvasWidth;
    out.height = totalHeight;
    const oCtx = out.getContext("2d");
    if (oCtx) {
      oCtx.font = fontSpec;
      oCtx.fillStyle = inkHex || "#14221B";
      oCtx.textBaseline = "top";
      finalLines.forEach((line, idx) => {
        oCtx.fillText(line, padX, padY + idx * lineHeight);
      });
    }

    const dataUrl = out.toDataURL("image/png");
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to render clean cursive sheet"));
      img.src = dataUrl;
    });
  }

  function findBlankCutRow(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minY: number,
    idealY: number,
    maxY: number
  ): number {
    const low = Math.max(0, Math.floor(minY));
    const high = Math.min(height - 1, Math.floor(maxY));
    if (low >= high) return Math.min(height, Math.round(idealY));

    const span = high - low + 1;
    const imgData = ctx.getImageData(0, low, width, span).data;
    const stride = width * 4;
    const sampleStep = Math.max(1, Math.floor(width / 320));

    let bestY = Math.round(idealY);
    let bestScore = Number.POSITIVE_INFINITY;

    for (let offset = 0; offset < span; offset++) {
      const y = low + offset;
      const rowOffset = offset * stride;
      let inkCount = 0;
      for (let x = 0; x < width; x += sampleStep) {
        const i = rowOffset + x * 4;
        // Sheet background is #FFFDF9 (255, 253, 249)
        if (imgData[i] < 236 || imgData[i + 1] < 233 || imgData[i + 2] < 226) {
          inkCount++;
        }
      }
      // Bias slightly toward rows closer to idealY when inkCount ties (e.g. 0)
      const score = inkCount * 10000 + Math.abs(y - idealY);
      if (score < bestScore) {
        bestScore = score;
        bestY = y;
      }
    }
    return bestY;
  }

  function encodeCanvasRegion(
    sourceCanvas: HTMLCanvasElement,
    startY: number,
    endY: number
  ): string | null {
    const sliceH = Math.max(1, endY - startY);
    const maxDim = 1920;
    const downScale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sliceH));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sourceCanvas.width * downScale));
    out.height = Math.max(1, Math.round(sliceH * downScale));
    const ctx = out.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#FFFDF9";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(
      sourceCanvas,
      0,
      startY,
      sourceCanvas.width,
      sliceH,
      0,
      0,
      out.width,
      out.height
    );
    return out.toDataURL("image/jpeg", 0.92);
  }

  async function handleCleanWriting() {
    if (isCleaningWriting) return;
    const existingImg = legacyImageRef.current;
    const newStrokes = strokesRef.current;

    // Always capture and format the ENTIRE page seamlessly (older + new writing together)
    const bounds = computeContentBounds(newStrokes, existingImg);
    if (!bounds) return;

    setCleanError(null);
    setIsCleaningWriting(true);

    try {
      const pad = 48;
      const cropX = bounds.minX - pad;
      const cropY = bounds.minY - pad;
      const rawW = Math.max(420, bounds.maxX - bounds.minX + pad * 2);
      const rawH = Math.max(260, bounds.maxY - bounds.minY + pad * 2);
      const scale = Math.min(1.5, 1600 / rawW, 12000 / rawH);

      const fullCanvas = document.createElement("canvas");
      fullCanvas.width = Math.max(1, Math.round(rawW * scale));
      fullCanvas.height = Math.max(1, Math.round(rawH * scale));
      const ctx = fullCanvas.getContext("2d");
      if (!ctx) throw new Error("Unable to prepare image for transcription");

      ctx.fillStyle = "#FFFDF9";
      ctx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
      ctx.save();
      ctx.scale(scale, scale);
      ctx.translate(-cropX, -cropY);
      if (existingImg) {
        ctx.drawImage(existingImg, 0, 0);
      }
      for (const stroke of newStrokes) {
        drawVectorStroke(ctx, stroke);
      }
      ctx.restore();

      const sliceImages: string[] = [];
      if (fullCanvas.height <= 1650) {
        const single = encodeCanvasRegion(fullCanvas, 0, fullCanvas.height);
        if (single) sliceImages.push(single);
      } else {
        let curY = 0;
        while (curY < fullCanvas.height) {
          if (fullCanvas.height - curY <= 1650) {
            const tail = encodeCanvasRegion(fullCanvas, curY, fullCanvas.height);
            if (tail) sliceImages.push(tail);
            break;
          }
          const cutY = findBlankCutRow(
            ctx,
            fullCanvas.width,
            fullCanvas.height,
            curY + 900,
            curY + 1300,
            curY + 1580
          );
          const nextY = Math.max(curY + 400, Math.min(fullCanvas.height, cutY));
          const band = encodeCanvasRegion(fullCanvas, curY, nextY);
          if (band) sliceImages.push(band);
          curY = nextY;
        }
      }

      const allLines: string[] = [];
      const mergedExtracted: ExtractedHandwritingFields = {};

      for (const imageDataUrl of sliceImages) {
        const response = await fetch("/api/admin/clean-writing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageDataUrl }),
        });

        const payload = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          lines?: string[];
          extracted?: ExtractedHandwritingFields;
          error?: string;
        };

        if (!response.ok || !payload.ok || !Array.isArray(payload.lines)) {
          throw new Error(
            payload.error || "Could not clean handwritten notes right now."
          );
        }

        allLines.push(...payload.lines);
        const ext = payload.extracted;
        if (ext) {
          if (ext.patientName && !mergedExtracted.patientName) {
            mergedExtracted.patientName = ext.patientName;
          }
          if (ext.phone && !mergedExtracted.phone) {
            mergedExtracted.phone = ext.phone;
          }
          if (ext.age && !mergedExtracted.age) {
            mergedExtracted.age = ext.age;
          }
          if (ext.diagnosis && !mergedExtracted.diagnosis) {
            mergedExtracted.diagnosis = ext.diagnosis;
          }
          if (ext.chiefComplaints) {
            mergedExtracted.chiefComplaints = mergedExtracted.chiefComplaints
              ? mergedExtracted.chiefComplaints.includes(ext.chiefComplaints)
                ? mergedExtracted.chiefComplaints
                : `${mergedExtracted.chiefComplaints}\n${ext.chiefComplaints}`
              : ext.chiefComplaints;
          }
          if (ext.prescription) {
            mergedExtracted.prescription = mergedExtracted.prescription
              ? mergedExtracted.prescription.includes(ext.prescription)
                ? mergedExtracted.prescription
                : `${mergedExtracted.prescription}\n${ext.prescription}`
              : ext.prescription;
          }
        }
      }

      if (allLines.length === 0) {
        throw new Error(
          "Could not recognize clear handwriting in the note. Try writing slightly larger and click Refine again."
        );
      }

      const finalImg = await renderCleanCursiveImage(allLines, inkColor);
      const { height: viewH } = viewportSizeRef.current;

      pushUndo();
      strokesRef.current = [];
      legacyImageRef.current = finalImg;
      cameraRef.current = {
        x: 0,
        y:
          existingImg && finalImg.height > viewH
            ? Math.max(0, finalImg.height - viewH + 40)
            : 0,
        zoom: 1,
      };

      scheduleRender(true);
      exportNote();

      if (onExtractedFields) {
        onExtractedFields(mergedExtracted);
      }
    } catch (err) {
      setCleanError(
        err instanceof Error ? err.message : "Failed to clean handwriting"
      );
    } finally {
      setIsCleaningWriting(false);
    }
  }

  function zoomByFactor(factor: number) {
    const cam = cameraRef.current;
    const { width: viewW, height: viewH } = viewportSizeRef.current;
    const nextZoom = clampZoom(cam.zoom * factor);
    if (nextZoom === cam.zoom) return;

    const cx = viewW / 2;
    const cy = viewH / 2;
    const worldCx = cam.x + cx / cam.zoom;
    const worldCy = cam.y + cy / cam.zoom;

    cameraRef.current = {
      x: worldCx - cx / nextZoom,
      y: worldCy - cy / nextZoom,
      zoom: nextZoom,
    };
    scheduleRender(true);
  }

  function handleResetOrFit() {
    const bounds = computeContentBounds(strokesRef.current, legacyImageRef.current);
    const { width: viewW, height: viewH } = viewportSizeRef.current;

    if (!bounds) {
      cameraRef.current = { x: 0, y: 0, zoom: 1 };
      scheduleRender(true);
      return;
    }

    const pad = 60;
    const contentW = Math.max(100, bounds.maxX - bounds.minX + pad * 2);
    const contentH = Math.max(100, bounds.maxY - bounds.minY + pad * 2);
    const fitZoom = clampZoom(Math.min(1.5, viewW / contentW, viewH / contentH));
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;

    cameraRef.current = {
      x: cx - viewW / (2 * fitZoom),
      y: cy - viewH / (2 * fitZoom),
      zoom: fitZoom,
    };
    scheduleRender(true);
  }

  function startThumbDrag(axis: "x" | "y", e: React.PointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget;
    const track = target.parentElement;
    if (!track) return;

    const trackRect = track.getBoundingClientRect();
    const startClient = axis === "x" ? e.clientX : e.clientY;
    const startCam = axis === "x" ? cameraRef.current.x : cameraRef.current.y;
    const metrics = computeScrollMetrics();
    const { width: viewW, height: viewH } = viewportSizeRef.current;
    const camZoom = cameraRef.current.zoom;

    const worldSpan =
      axis === "x"
        ? Math.max(1, metrics.maxX - metrics.minX - viewW / camZoom)
        : Math.max(1, metrics.maxY - metrics.minY - viewH / camZoom);
    const trackSpan =
      axis === "x"
        ? Math.max(1, trackRect.width * (1 - metrics.hWidthPct / 100))
        : Math.max(1, trackRect.height * (1 - metrics.vHeightPct / 100));

    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const onMove = (ev: PointerEvent) => {
      const deltaPx = (axis === "x" ? ev.clientX : ev.clientY) - startClient;
      const deltaWorld = (deltaPx / trackSpan) * worldSpan;
      if (axis === "x") {
        cameraRef.current = {
          ...cameraRef.current,
          x: Math.min(metrics.maxX - viewW / camZoom, Math.max(metrics.minX, startCam + deltaWorld)),
        };
      } else {
        cameraRef.current = {
          ...cameraRef.current,
          y: Math.min(metrics.maxY - viewH / camZoom, Math.max(metrics.minY, startCam + deltaWorld)),
        };
      }
      scheduleRender(true);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleTrackClick(axis: "x" | "y", e: React.MouseEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const metrics = scrollMetrics;
    const cam = cameraRef.current;
    const { width: viewW, height: viewH } = viewportSizeRef.current;

    if (axis === "x") {
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const worldW = viewW / cam.zoom;
      const targetX = metrics.minX + ratio * (metrics.maxX - metrics.minX) - worldW / 2;
      cameraRef.current = { ...cam, x: targetX };
    } else {
      const ratio = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const worldH = viewH / cam.zoom;
      const targetY = metrics.minY + ratio * (metrics.maxY - metrics.minY) - worldH / 2;
      cameraRef.current = { ...cam, y: targetY };
    }
    scheduleRender(true);
  }

  return (
    <div
      className={`border border-[#C5A059]/35 bg-[#FAF8F5] dark:bg-[#090D0B] overflow-hidden shadow-sm ${
        fullHeight ? "h-full flex flex-col rounded-none border-0" : "rounded-2xl"
      }`}
    >
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 px-3 py-2.5 border-b border-[#E8E1D5] dark:border-white/10 bg-white/90 dark:bg-[#0D1411]">
        {/* Left: Pen / Eraser / Scroll + Colors + Sizes */}
        <div className="flex flex-wrap items-center gap-1.5">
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
            <button
              type="button"
              onClick={() => setTool("pan")}
              aria-pressed={tool === "pan"}
              aria-label="Scroll and pan tool"
              className={`min-h-8 min-w-8 px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                tool === "pan"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B]"
              }`}
            >
              <Move className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Scroll</span>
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

        {/* Right: Infinite Zoom, Fit, Palm Rejection, Lines, Undo, Clear, Expand */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908]">
            <button
              type="button"
              onClick={() => zoomByFactor(1 / 1.25)}
              aria-label="Zoom out"
              className="min-h-8 min-w-8 px-1.5 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer flex items-center justify-center"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                cameraRef.current = { ...cameraRef.current, zoom: 1 };
                scheduleRender(true);
              }}
              aria-label="Reset zoom to 100 percent"
              className="min-h-8 px-1.5 text-[11px] font-mono font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              {zoomLabel}
            </button>
            <button
              type="button"
              onClick={() => zoomByFactor(1.25)}
              aria-label="Zoom in"
              className="min-h-8 min-w-8 px-1.5 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer flex items-center justify-center"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleResetOrFit}
              title="Fit all notes on screen"
              aria-label="Fit all notes or recenter"
              className="min-h-8 min-w-8 px-1.5 border-l border-[#E8E1D5] dark:border-white/10 text-[#0E7C7B] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer flex items-center justify-center"
            >
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !cursiveMode;
              cursiveModeRef.current = next;
              setCursiveMode(next);
            }}
            aria-pressed={cursiveMode}
            aria-label="Clean cursive ink smoothing"
            className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
              cursiveMode
                ? "bg-[#0E7C7B]/15 border-[#0E7C7B]/50 text-[#0E7C7B] dark:text-[#2DD4BF]"
                : "border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
            }`}
          >
            <Feather className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cursive</span>
          </button>

          <button
            type="button"
            onClick={() => {
              userOverrodeTouchModeRef.current = true;
              const next = !pencilOnly;
              pencilOnlyRef.current = next;
              setPencilOnly(next);
            }}
            aria-pressed={pencilOnly}
            aria-label="Stylus only mode (palm rejection)"
            className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
              pencilOnly
                ? "bg-[#C5A059]/20 border-[#C5A059] text-[#967531] dark:text-[#E5C583]"
                : "border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
            }`}
          >
            <Hand className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pencilOnly ? "Stylus Only" : "Pen + Touch"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDotGrid((v) => !v)}
            aria-pressed={showDotGrid}
            aria-label="Toggle dot grid"
            className={`min-h-8 min-w-8 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              showDotGrid
                ? "border-[#C5A059]/50 bg-[#C5A059]/10 text-[#14221B] dark:text-[#FAF8F5]"
                : "border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7]"
            }`}
          >
            <Grip className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleCleanWriting}
            disabled={!hasContent || isCleaningWriting}
            title="Refine the entire sheet into neat cursive handwriting"
            aria-label="Refine handwritten notes into neat cursive writing"
            className="min-h-8 px-2.5 py-1 rounded-lg bg-[#0E7C7B] hover:bg-[#0B6665] text-white border border-[#0E7C7B] disabled:opacity-35 transition-colors cursor-pointer inline-flex items-center gap-1.5 text-[11px] font-semibold shadow-sm"
          >
            {isCleaningWriting ? (
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{isCleaningWriting ? "Refining..." : "Refine"}</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            title="Undo (Ctrl/Cmd+Z)"
            aria-label="Undo last stroke"
            className="min-h-8 min-w-8 px-2 py-1 rounded-lg border border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] disabled:opacity-35 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            title="Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)"
            aria-label="Redo last undone stroke"
            className="min-h-8 min-w-8 px-2 py-1 rounded-lg border border-[#E8E1D5] dark:border-white/10 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] disabled:opacity-35 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
          >
            <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Redo</span>
          </button>

          {confirmClear ? (
            <button
              type="button"
              onClick={handleClear}
              onMouseLeave={() => setConfirmClear(false)}
              aria-label="Confirm clearing current handwritten page"
              className="min-h-8 min-w-8 px-2.5 py-1 rounded-lg border border-red-500 bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Confirm Clear</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={!hasContent}
              aria-label="Clear current handwritten page"
              className="min-h-8 min-w-8 px-2 py-1 rounded-lg border border-[#E8E1D5] dark:border-white/10 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-35 transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}

          {/* Discrete Multi-Page Controls */}
          <div className="inline-flex items-center rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] overflow-hidden">
            <button
              type="button"
              onClick={() => handleSelectPage(currentPageIdx - 1)}
              disabled={currentPageIdx === 0}
              aria-label="Previous prescription page"
              className="min-h-8 px-1.5 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] disabled:opacity-35 cursor-pointer flex items-center justify-center"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="px-2 text-[11px] font-mono font-semibold text-[#14221B] dark:text-[#FAF8F5] whitespace-nowrap">
              Page {currentPageIdx + 1} of {pageCount}
            </span>
            <button
              type="button"
              onClick={() => handleSelectPage(currentPageIdx + 1)}
              disabled={currentPageIdx >= pageCount - 1}
              aria-label="Next prescription page"
              className="min-h-8 px-1.5 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] disabled:opacity-35 cursor-pointer flex items-center justify-center"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleAddPage}
              title="Add new prescription page"
              aria-label="Add page"
              className="min-h-8 px-2 border-l border-[#E8E1D5] dark:border-white/10 text-[#0E7C7B] dark:text-[#2DD4BF] hover:bg-[#0E7C7B]/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">+ Page</span>
            </button>
            {pageCount > 1 && strokesRef.current.length === 0 && !legacyImageRef.current && (
              <button
                type="button"
                onClick={handleDeleteCurrentPage}
                title="Delete empty page"
                aria-label="Delete empty page"
                className="min-h-8 px-2 border-l border-[#E8E1D5] dark:border-white/10 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[11px] font-semibold cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-pressed={isExpanded}
              aria-label={isExpanded ? "Collapse freeform notepad" : "Expand freeform notepad"}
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

      {/* Infinite Canvas + Visible Vertical & Horizontal Scrollers */}
      <div
        className={`grid grid-cols-[1fr_16px] grid-rows-[1fr_16px] bg-[#EDE6D8] dark:bg-[#050806] ${
          fullHeight ? "flex-1 min-h-0" : ""
        }`}
      >
        {/* Drawing Viewport */}
        <div
          id={viewportId}
          ref={viewportRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          style={{
            touchAction: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
          }}
          className={`relative w-full overflow-hidden select-none ${
            fullHeight
              ? "h-full min-h-[260px]"
              : isExpanded
              ? "h-[55vh] min-h-[420px]"
              : "h-[360px] sm:h-[420px]"
          }`}
        >
          {cleanError && (
            <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-md w-[calc(100%-24px)] rounded-xl bg-red-50/95 dark:bg-[#221010]/95 border border-red-300 dark:border-red-500/40 px-3 py-2 text-xs text-red-700 dark:text-red-300 shadow-lg flex items-center justify-between gap-2">
              <span>{cleanError}</span>
              <button
                type="button"
                onClick={() => setCleanError(null)}
                className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          <canvas
            ref={bgCanvasRef}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none block"
          />

          {!hasContent && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <p className="text-xs sm:text-sm font-medium text-[#5C6B62]/65">
                Infinite freeform notepad — write with stylus, mouse, or touch
              </p>
              <p className="text-[11px] text-[#5C6B62]/50 mt-0.5">
                {pencilOnly
                  ? "Stylus Only ON: 1 finger scrolls • 2 fingers pinch-zoom • Stylus draws"
                  : "Pinch with 2 fingers to zoom & pan • Use scrollers on right & bottom"}
              </p>
            </div>
          )}

          <canvas
            ref={canvasRef}
            aria-label="Freeform consultation notepad"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
            style={{
              touchAction: "none",
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
            }}
            className={`relative z-10 w-full h-full block ${
              tool === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
            }`}
          />
        </div>

        {/* Vertical Scroller */}
        <div
          role="scrollbar"
          aria-controls={viewportId}
          aria-label="Vertical notepad scroller"
          aria-orientation="vertical"
          aria-valuenow={Math.round(scrollMetrics.vTopPct)}
          onClick={(e) => handleTrackClick("y", e)}
          className="relative w-4 bg-[#E8E1D5]/70 dark:bg-[#101814] border-l border-[#D8CFBE] dark:border-white/10 select-none cursor-pointer"
          style={{ touchAction: "none" }}
        >
          <div
            onPointerDown={(e) => startThumbDrag("y", e)}
            style={{
              top: `${scrollMetrics.vTopPct}%`,
              height: `${scrollMetrics.vHeightPct}%`,
            }}
            className="absolute inset-x-0.5 rounded-full bg-[#C5A059]/75 hover:bg-[#C5A059] active:bg-[#967531] cursor-grab active:cursor-grabbing transition-colors"
          />
        </div>

        {/* Horizontal Scroller */}
        <div
          role="scrollbar"
          aria-controls={viewportId}
          aria-label="Horizontal notepad scroller"
          aria-orientation="horizontal"
          aria-valuenow={Math.round(scrollMetrics.hLeftPct)}
          onClick={(e) => handleTrackClick("x", e)}
          className="relative h-4 bg-[#E8E1D5]/70 dark:bg-[#101814] border-t border-[#D8CFBE] dark:border-white/10 select-none cursor-pointer"
          style={{ touchAction: "none" }}
        >
          <div
            onPointerDown={(e) => startThumbDrag("x", e)}
            style={{
              left: `${scrollMetrics.hLeftPct}%`,
              width: `${scrollMetrics.hWidthPct}%`,
            }}
            className="absolute inset-y-0.5 rounded-full bg-[#C5A059]/75 hover:bg-[#C5A059] active:bg-[#967531] cursor-grab active:cursor-grabbing transition-colors"
          />
        </div>

        {/* Corner Recenter Button */}
        <button
          type="button"
          onClick={handleResetOrFit}
          aria-label="Recenter notepad view"
          className="w-4 h-4 bg-[#E8E1D5] dark:bg-[#141D18] border-l border-t border-[#D8CFBE] dark:border-white/10 flex items-center justify-center text-[#967531] dark:text-[#E5C583] hover:bg-[#C5A059]/20 cursor-pointer"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
        </button>
      </div>

      {/* Footer Status */}
      <div className="px-3 py-1.5 border-t border-[#E8E1D5] dark:border-white/10 bg-white/60 dark:bg-[#0D1411] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#5C6B62] dark:text-[#A3ACA7]">
        <span>
          {detectedPen
            ? "Stylus pressure active • Infinite zoom (1%–10000%) & free scroll"
            : "Pinch, Ctrl+Scroll, or +/- for infinite zoom • Drag scrollers or use Scroll tool"}
        </span>
        <span>{hasContent ? "Handwritten note attached" : "Blank infinite sheet"}</span>
      </div>
    </div>
  );
});
