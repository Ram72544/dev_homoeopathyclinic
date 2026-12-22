"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { VitalisIcon } from "@/components/ui/vitalis-icon";
import {
  ArrowLeft,
  BookOpen,
  Highlighter,
  PenTool,
  Eraser,
  MousePointer2,
  Bookmark,
  BookmarkCheck,
  Search,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Sun,
  Coffee,
  Moon,
  Download,
  Undo2,
  Trash2,
  Upload,
  StickyNote,
  PanelRightOpen,
  PanelRightClose,
  Loader2,
  Check,
  X,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  STUDY_BOOKS,
  HIGHLIGHT_COLORS,
  emptyStudyBookState,
  resolveStudyBook,
  type StudyBookMeta,
  type StudyBookState,
  type HighlightColor,
  type TextHighlight,
  type InkStudyStroke,
} from "@vitalis/lib/study-books";
import {
  listCustomBooks,
  saveCustomBook,
  getCustomBookBytes,
  deleteCustomBook,
  getCachedBookTextIndex,
  saveCachedBookTextIndex,
} from "@vitalis/lib/study-custom-books";

type ReaderTool = "select" | "highlight" | "pen" | "eraser";
type ReaderTheme = "paper" | "sepia" | "night";
type SidebarTab = "notes" | "highlights" | "bookmarks";

interface SearchSnippet {
  before: string;
  match: string;
  after: string;
}

interface SearchHit {
  page: number;
  heading: string;
  matchCount: number;
  isHeadingMatch: boolean;
  matchKind: "exact" | "related";
  matchedTerm: string;
  snippets: SearchSnippet[];
}

interface RelatedTermHit {
  term: string;
  pageCount: number;
}

const LOCAL_STATE_PREFIX = "clinic_study_notes_v1_";

function makeStudyId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0.9,
    Number.isFinite(g) ? g : 0.8,
    Number.isFinite(b) ? b : 0.2,
  ];
}

export function StudyReader({ initialBookId }: { initialBookId?: string }) {
  const [customBooks, setCustomBooks] = useState<StudyBookMeta[]>([]);
  const [selectedBook, setSelectedBook] = useState<StudyBookMeta | null>(() =>
    resolveStudyBook(initialBookId)
  );

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");
  const [scale, setScale] = useState<number>(1.0);
  const [viewportBox, setViewportBox] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const [basePageSize, setBasePageSize] = useState<{ w: number; h: number }>({
    w: 595,
    h: 842,
  });
  const [isLoadingPdf, setIsLoadingPdf] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Study tools & theme
  const [tool, setTool] = useState<ReaderTool>("select");
  const [highlightColor, setHighlightColor] = useState<HighlightColor>("yellow");
  const [penColor, setPenColor] = useState<string>("#0E7C7B");
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>("sepia");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isShelfOpen, setIsShelfOpen] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isChromeHidden, setIsChromeHidden] = useState<boolean>(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("notes");
  const [flipAnim, setFlipAnim] = useState<{
    dir: "next" | "prev";
    seq: number;
    startProgress: number;
  } | null>(null);

  // Annotations & persistence
  const [bookState, setBookState] = useState<StudyBookState>(() =>
    emptyStudyBookState(STUDY_BOOKS[0].id)
  );
  const [undoStates, setUndoStates] = useState<StudyBookState[]>([]);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  // Selection highlight prompt
  const [selectionDraft, setSelectionDraft] = useState<{
    text: string;
    rects: Array<{ x: number; y: number; w: number; h: number }>;
  } | null>(null);

  // Search
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [relatedTerms, setRelatedTerms] = useState<RelatedTermHit[]>([]);
  const [activeSearchIdx, setActiveSearchIdx] = useState<number | null>(null);
  const [isSearchPanelMinimized, setIsSearchPanelMinimized] = useState<boolean>(false);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const pageTextIndexRef = useRef<{
    bookId: string;
    pages: Array<{ page: number; text: string; lower: string; heading: string }>;
  } | null>(null);
  const indexAbortRef = useRef<AbortController | null>(null);
  const searchGenerationRef = useRef<number>(0);

  // Upload state
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Full-screen pinch-to-zoom state (applies strictly to pageContainerRef)
  const pinchKey = `${isFullscreen ? 1 : 0}:${selectedBook?.id ?? ""}:${currentPage}`;
  const [pinchState, setPinchState] = useState<{ key: string; scale: number }>({
    key: pinchKey,
    scale: 1,
  });
  const pinchScale = pinchState.key === pinchKey ? pinchState.scale : 1;
  const pinchScaleRef = useRef<number>(1);
  const pinchRef = useRef<{ startDist: number; startScale: number } | null>(null);

  // Canvas & Layer Refs
  const readerRootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const flipSheetElRef = useRef<HTMLDivElement>(null);
  const flipSheetCanvasRef = useRef<HTMLCanvasElement>(null);
  const flipBackCanvasRef = useRef<HTMLCanvasElement>(null);
  const underneathVeilRef = useRef<HTMLDivElement>(null);
  const liveDragOverlayRef = useRef<HTMLDivElement>(null);
  const liveDragCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveDragBackCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveDragGlossRef = useRef<HTMLDivElement>(null);
  const pendingFlipSnapRef = useRef<HTMLCanvasElement | null>(null);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelLockUntilRef = useRef<number>(0);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInteractingChromeRef = useRef<boolean>(false);

  // Adjacent pre-rendered page cache for instant 0ms page turns
  const pageCacheRef = useRef<
    Map<
      string,
      {
        canvas: HTMLCanvasElement;
        textContent: Awaited<ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["getTextContent"]>>;
        cssW: number;
        cssH: number;
        targetW: number;
        targetH: number;
        dpr: number;
        scaleVal: number;
      }
    >
  >(new Map());

  // Active stroke drawing ref
  const activeStrokeRef = useRef<InkStudyStroke | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rawPdfBytesRef = useRef<ArrayBuffer | null>(null);
  const latestStrokesRef = useRef<InkStudyStroke[]>([]);
  const drawInkOverlayRef = useRef<(strokes: InkStudyStroke[]) => void>(() => {});

  const allBooks = [...STUDY_BOOKS, ...customBooks];

  // Load IndexedDB custom uploaded books on mount
  useEffect(() => {
    let active = true;
    listCustomBooks()
      .then((books) => {
        if (!active) return;
        setCustomBooks(books);
        if (initialBookId) {
          const match = [...STUDY_BOOKS, ...books].find((b) => b.id === initialBookId);
          if (match) setSelectedBook(match);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialBookId]);

  // Persist helper (localStorage immediately + debounced Firestore PUT)
  const persistRemoteState = useCallback(async (nextState: StudyBookState) => {
    setSaveStatus("saving");
    setSaveErrorMsg(null);
    try {
      const res = await fetch("/api/admin/study-notes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: nextState.bookId, state: nextState }),
      });
      const payload = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !payload?.ok) {
        setSaveStatus("error");
        setSaveErrorMsg(payload?.error || `Sync failed (${res.status})`);
        return;
      }
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
      setSaveErrorMsg("Network error saving study notes");
    }
  }, []);

  const scheduleSaveState = useCallback(
    (nextState: StudyBookState) => {
      try {
        localStorage.setItem(
          `${LOCAL_STATE_PREFIX}${nextState.bookId}`,
          JSON.stringify(nextState)
        );
      } catch {
        // Ignore storage quota errors
      }

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveStatus("saving");
      setSaveErrorMsg(null);
      saveTimerRef.current = setTimeout(() => {
        void persistRemoteState(nextState);
      }, 650);
    },
    [persistRemoteState]
  );

  const updateBookState = useCallback(
    (updater: (prev: StudyBookState) => StudyBookState, pushUndoSnapshot = false) => {
      setBookState((prev) => {
        if (pushUndoSnapshot) {
          setUndoStates((u) => [...u.slice(-24), prev]);
        }
        const next = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        scheduleSaveState(next);
        return next;
      });
    },
    [scheduleSaveState]
  );

  // Load selected PDF + annotations
  useEffect(() => {
    if (!selectedBook) return;
    let cancelled = false;
    let loadedTask: { destroy: () => Promise<void> } | null = null;

    async function loadBookAndState() {
      if (!selectedBook) return;
      setIsLoadingPdf(true);
      setPdfError(null);
      setSelectionDraft(null);
      setSearchTerm("");
      setSearchResults([]);
      setRelatedTerms([]);
      setActiveSearchIdx(null);
      setIsSearchPanelMinimized(false);
      indexAbortRef.current?.abort();
      indexAbortRef.current = null;
      searchGenerationRef.current += 1;
      setIsSearching(false);
      pageTextIndexRef.current = null;
      setUndoStates([]);
      setSaveStatus("idle");
      setSaveErrorMsg(null);

      // 1. Hydrate localStorage annotations first for instant feel
      let initialAnnotations = emptyStudyBookState(selectedBook.id);
      try {
        const cached = localStorage.getItem(`${LOCAL_STATE_PREFIX}${selectedBook.id}`);
        if (cached) {
          initialAnnotations = { ...initialAnnotations, ...(JSON.parse(cached) as StudyBookState) };
        }
      } catch {
        // Ignore parse error
      }
      if (!cancelled) {
        setBookState(initialAnnotations);
        const startPage = Math.max(1, initialAnnotations.lastPage || 1);
        setCurrentPage(startPage);
        setPageInput(String(startPage));
      }

      // 2. Sync remote Firestore study notes if newer
      const localUpdatedMs =
        initialAnnotations.updatedAt && initialAnnotations.updatedAt !== "1970-01-01T00:00:00.000Z"
          ? Date.parse(initialAnnotations.updatedAt) || 0
          : 0;
      fetch(`/api/admin/study-notes?bookId=${encodeURIComponent(selectedBook.id)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (cancelled || !res?.data) return;
          const remote = res.data as StudyBookState;
          const remoteUpdatedMs = remote.updatedAt ? Date.parse(remote.updatedAt) || 0 : 0;
          if (localUpdatedMs === 0 || remoteUpdatedMs > localUpdatedMs) {
            setBookState(remote);
            try {
              localStorage.setItem(
                `${LOCAL_STATE_PREFIX}${selectedBook.id}`,
                JSON.stringify(remote)
              );
            } catch {
              // Ignore storage quota errors
            }
            if (remote.lastPage) {
              setCurrentPage(remote.lastPage);
              setPageInput(String(remote.lastPage));
            }
          }
        })
        .catch(() => {});

      // 3. Load PDF bytes & initialize PDF.js
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        let buffer: ArrayBuffer;
        if (selectedBook.isCustom) {
          const customBytes = await getCustomBookBytes(selectedBook.id);
          if (!customBytes) throw new Error("Custom PDF bytes missing in browser storage.");
          buffer = customBytes;
        } else {
          const resp = await fetch(selectedBook.fileUrl);
          if (!resp.ok) throw new Error(`Failed to fetch ${selectedBook.shortTitle} (${resp.status})`);
          buffer = await resp.arrayBuffer();
        }

        if (cancelled) return;
        rawPdfBytesRef.current = buffer.slice(0);

        const loadingTask = pdfjs.getDocument({ data: buffer });
        loadedTask = loadingTask;
        const doc = await loadingTask.promise;
        if (cancelled) {
          loadingTask.destroy().catch(() => {});
          return;
        }

        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setCurrentPage((p) => Math.min(Math.max(1, p), doc.numPages));
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : "Could not load PDF book.");
        }
      } finally {
        if (!cancelled) setIsLoadingPdf(false);
      }
    }

    loadBookAndState();

    return () => {
      cancelled = true;
      indexAbortRef.current?.abort();
      indexAbortRef.current = null;
      loadedTask?.destroy().catch(() => {});
    };
  }, [selectedBook]);

  // Draw page ink & highlight strokes overlay
  const drawInkOverlay = useCallback(
    (strokes: InkStudyStroke[], active?: InkStudyStroke | null) => {
      const canvas = inkCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const renderStroke = (s: InkStudyStroke) => {
        if (s.pts.length === 0) return;
        ctx.save();
        ctx.lineCap = s.mode === "highlight" ? "square" : "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = s.mode === "highlight" ? 0.36 : 0.92;
        ctx.lineWidth = Math.max(1.5, s.width * canvas.width);

        ctx.beginPath();
        ctx.moveTo(s.pts[0].x * canvas.width, s.pts[0].y * canvas.height);
        for (let i = 1; i < s.pts.length; i++) {
          ctx.lineTo(s.pts[i].x * canvas.width, s.pts[i].y * canvas.height);
        }
        if (s.pts.length === 1) {
          ctx.lineTo(
            s.pts[0].x * canvas.width + 0.5,
            s.pts[0].y * canvas.height + 0.5
          );
        }
        ctx.stroke();
        ctx.restore();
      };

      for (const s of strokes) {
        if (s.page === currentPage) renderStroke(s);
      }
      if (active && active.page === currentPage) renderStroke(active);
    },
    [currentPage]
  );

  const effectiveChromeHidden =
    isChromeHidden &&
    tool === "select" &&
    searchResults.length === 0 &&
    relatedTerms.length === 0 &&
    !selectionDraft;
  const showChrome = !isFullscreen && !effectiveChromeHidden;

  // Responsive Fit-to-Screen base scale:
  // - In Full Screen mode: fill full available screen width (zero side gaps, large readable text)
  // - Otherwise: portrait fits width; landscape fits full page height
  const fitScale = (() => {
    if (viewportBox.w <= 0 || viewportBox.h <= 0 || basePageSize.w <= 0 || basePageSize.h <= 0) {
      return 1.0;
    }
    const padX = isFullscreen ? 0 : showChrome ? 32 : 4;
    const padY = isFullscreen ? 0 : showChrome ? 32 : 4;
    const availW = Math.max(240, viewportBox.w - padX);
    const availH = Math.max(300, viewportBox.h - padY);
    if (isFullscreen || availW <= availH * 1.05) {
      return availW / basePageSize.w;
    }
    return Math.max(0.65, availH / basePageSize.h);
  })();

  const renderScale = +Math.max(0.45, Math.min(4.5, fitScale * scale)).toFixed(3);

  // Track PDF viewport size cleanly across tablet orientation, window resize & panel collapse
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const updateSize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setViewportBox((prev) =>
          prev.w === el.clientWidth && prev.h === el.clientHeight
            ? prev
            : { w: el.clientWidth, h: el.clientHeight }
        );
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Clear pre-rendered page cache when switching books
  useEffect(() => {
    const cache = pageCacheRef.current;
    return () => {
      for (const entry of cache.values()) {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
      }
      cache.clear();
    };
  }, [pdfDoc]);

  // Render active PDF page (instant from adjacent cache when pre-warmed) + pre-render neighbors
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const bookKey = selectedBook?.id || "book";
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cacheKey = (p: number) =>
      `${bookKey}:${p}:${Math.round(renderScale * 100)}:${Math.round(dpr * 100)}`;

    async function renderAndCachePage(pageNum: number) {
      if (!pdfDoc) return null;
      const key = cacheKey(pageNum);
      const existing = pageCacheRef.current.get(key);
      if (existing) return existing;

      const page = await pdfDoc.getPage(pageNum);
      if (cancelled) return null;

      if (pageNum === currentPage) {
        const unscaled = page.getViewport({ scale: 1 });
        setBasePageSize((prev) =>
          Math.abs(prev.w - unscaled.width) < 1 && Math.abs(prev.h - unscaled.height) < 1
            ? prev
            : { w: unscaled.width, h: unscaled.height }
        );
      }

      const viewport = page.getViewport({ scale: renderScale });
      const cssW = Math.floor(viewport.width);
      const cssH = Math.floor(viewport.height);
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);

      const offscreen = document.createElement("canvas");
      offscreen.width = targetW;
      offscreen.height = targetH;
      const offCtx = offscreen.getContext("2d");
      if (!offCtx) return null;

      const renderTask = page.render({
        canvas: offscreen,
        canvasContext: offCtx,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      await renderTask.promise;
      if (cancelled) {
        offscreen.width = 0;
        offscreen.height = 0;
        return null;
      }

      const textContent = await page.getTextContent();
      if (cancelled) {
        offscreen.width = 0;
        offscreen.height = 0;
        return null;
      }

      const entry = {
        canvas: offscreen,
        textContent,
        cssW,
        cssH,
        targetW,
        targetH,
        dpr,
        scaleVal: renderScale,
      };

      const cache = pageCacheRef.current;
      cache.set(key, entry);
      if (cache.size > 6) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey && oldestKey !== key) {
          const evicted = cache.get(oldestKey);
          if (evicted) {
            evicted.canvas.width = 0;
            evicted.canvas.height = 0;
          }
          cache.delete(oldestKey);
        }
      }
      return entry;
    }

    async function renderActiveAndWarmNeighbors() {
      if (!pdfDoc) return;
      const canvas = pdfCanvasRef.current;
      const textHost = textLayerRef.current;
      const inkCanvas = inkCanvasRef.current;
      const pageContainer = pageContainerRef.current;
      if (!canvas || !textHost || !inkCanvas || !pageContainer) return;

      try {
        const pdfjs = await import("pdfjs-dist");
        const entry = await renderAndCachePage(currentPage);
        if (cancelled || !entry) return;

        pageContainer.style.width = `${entry.cssW}px`;
        pageContainer.style.height = `${entry.cssH}px`;

        if (canvas.width !== entry.targetW || canvas.height !== entry.targetH) {
          canvas.width = entry.targetW;
          canvas.height = entry.targetH;
        }
        canvas.style.width = `${entry.cssW}px`;
        canvas.style.height = `${entry.cssH}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, entry.targetW, entry.targetH);
        ctx.drawImage(entry.canvas, 0, 0);

        if (inkCanvas.width !== entry.targetW || inkCanvas.height !== entry.targetH) {
          inkCanvas.width = entry.targetW;
          inkCanvas.height = entry.targetH;
        }
        inkCanvas.style.width = `${entry.cssW}px`;
        inkCanvas.style.height = `${entry.cssH}px`;
        drawInkOverlayRef.current(latestStrokesRef.current);

        textHost.innerHTML = "";
        textHost.style.setProperty("--total-scale-factor", String(renderScale));
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: renderScale });
        const layer = new pdfjs.TextLayer({
          textContentSource: entry.textContent,
          container: textHost,
          viewport,
        });
        await layer.render();

        // Pre-render N+1 and N-1 in idle background so page flips never block compositor frames
        idleTimer = setTimeout(async () => {
          if (cancelled || !pdfDoc) return;
          try {
            if (currentPage < totalPages) await renderAndCachePage(currentPage + 1);
            if (!cancelled && currentPage > 1) await renderAndCachePage(currentPage - 1);
          } catch {
            // Ignore speculative pre-render errors
          }
        }, 70);
      } catch {
        // Ignore cancellation during fast page flips
      }
    }

    renderActiveAndWarmNeighbors();

    return () => {
      cancelled = true;
      if (idleTimer) clearTimeout(idleTimer);
    };
  }, [pdfDoc, currentPage, renderScale, totalPages, selectedBook?.id]);

  // Keep ink overlay synced when strokes, zoom, or responsive fit changes
  useEffect(() => {
    latestStrokesRef.current = bookState.strokes;
    drawInkOverlayRef.current = drawInkOverlay;
    drawInkOverlay(bookState.strokes);
  }, [bookState.strokes, currentPage, renderScale, drawInkOverlay]);

  const captureCurrentPageSnapshot = useCallback((): HTMLCanvasElement | null => {
    const srcCanvas = pdfCanvasRef.current;
    if (!srcCanvas || srcCanvas.width === 0 || srcCanvas.height === 0) return null;
    const snap = document.createElement("canvas");
    snap.width = srcCanvas.width;
    snap.height = srcCanvas.height;
    const snapCtx = snap.getContext("2d");
    if (!snapCtx) return null;
    snapCtx.drawImage(srcCanvas, 0, 0);
    const inkCanvas = inkCanvasRef.current;
    if (inkCanvas && inkCanvas.width > 0 && inkCanvas.height > 0) {
      snapCtx.drawImage(inkCanvas, 0, 0, snap.width, snap.height);
    }
    return snap;
  }, []);

  const goToPage = useCallback(
    (page: number, startProgress = 0) => {
      if (!totalPages) return;
      const clamped = Math.min(Math.max(1, page), totalPages);
      if (clamped !== currentPage) {
        const dir: "next" | "prev" = clamped > currentPage ? "next" : "prev";
        pendingFlipSnapRef.current = captureCurrentPageSnapshot();
        const normStart = Math.min(Math.max(0, startProgress), 0.85);
        const durationMs = Math.max(420, Math.round(1450 * (1 - normStart)));
        if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
        setFlipAnim((prev) => ({
          dir,
          seq: (prev?.seq ?? 0) + 1,
          startProgress: normStart,
        }));
        flipTimerRef.current = setTimeout(() => {
          setFlipAnim(null);
          flipTimerRef.current = null;
        }, durationMs + 50);
      }
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      setSelectionDraft(null);
      viewportRef.current?.scrollTo({ top: 0 });
      updateBookState((prev) => ({ ...prev, lastPage: clamped }));
    },
    [currentPage, totalPages, captureCurrentPageSnapshot, updateBookState]
  );

  // Two-sided 3D hinged book page turn (0deg -> ±178deg over 1450ms with paper backside)
  useLayoutEffect(() => {
    if (!flipAnim) return;
    const dst = flipSheetCanvasRef.current;
    const dstBack = flipBackCanvasRef.current;
    const sheetEl = flipSheetElRef.current;
    const veilEl = underneathVeilRef.current;
    const snap = pendingFlipSnapRef.current;
    if (!dst || !sheetEl || !snap || snap.width === 0 || snap.height === 0) return;

    dst.width = snap.width;
    dst.height = snap.height;
    const dstCtx = dst.getContext("2d");
    if (dstCtx) {
      dstCtx.clearRect(0, 0, dst.width, dst.height);
      dstCtx.drawImage(snap, 0, 0);
    }
    if (dstBack) {
      dstBack.width = snap.width;
      dstBack.height = snap.height;
      const backCtx = dstBack.getContext("2d");
      if (backCtx) {
        backCtx.clearRect(0, 0, dstBack.width, dstBack.height);
        backCtx.drawImage(snap, 0, 0);
      }
    }

    const p = flipAnim.startProgress;
    const sign = flipAnim.dir === "next" ? -1 : 1;
    const maxAngle = sign * 178;
    const startDeg = sign * 155 * p;
    const deg1 = startDeg + (maxAngle - startDeg) * 0.25;
    const deg2 = startDeg + (maxAngle - startDeg) * 0.52;
    const deg3 = startDeg + (maxAngle - startDeg) * 0.82;
    const deg4 = startDeg + (maxAngle - startDeg) * 0.94;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    const duration = prefersReduced
      ? 280
      : Math.max(420, Math.round(1450 * (1 - p)));

    sheetEl.style.transformOrigin =
      flipAnim.dir === "next" ? "left center" : "right center";

    const sheetAnim = prefersReduced
      ? sheetEl.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration,
          easing: "ease-out",
          fill: "forwards",
        })
      : sheetEl.animate(
          [
            {
              offset: 0,
              transform: `perspective(1800px) rotateY(${startDeg}deg) translateZ(3px)`,
              opacity: 1,
            },
            {
              offset: 0.25,
              transform: `perspective(1800px) rotateY(${deg1}deg) translateZ(6px)`,
              opacity: 1,
            },
            {
              offset: 0.52,
              transform: `perspective(1800px) rotateY(${deg2}deg) translateZ(8px)`,
              opacity: 1,
            },
            {
              offset: 0.82,
              transform: `perspective(1800px) rotateY(${deg3}deg) translateZ(4px)`,
              opacity: 1,
            },
            {
              offset: 0.94,
              transform: `perspective(1800px) rotateY(${deg4}deg) translateZ(2px)`,
              opacity: 0.65,
            },
            {
              offset: 1,
              transform: `perspective(1800px) rotateY(${maxAngle}deg) translateZ(1px)`,
              opacity: 0,
            },
          ],
          {
            duration,
            easing: "cubic-bezier(0.42, 0, 0.25, 1)",
            fill: "forwards",
          }
        );

    const veilAnim = veilEl?.animate(
      [
        { offset: 0, opacity: Math.max(0, 0.22 * (1 - p)) },
        { offset: 0.6, opacity: Math.max(0, 0.1 * (1 - p)) },
        { offset: 1, opacity: 0 },
      ],
      { duration, easing: "ease-out", fill: "forwards" }
    );

    return () => {
      sheetAnim.cancel();
      veilAnim?.cancel();
    };
  }, [flipAnim]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      if (wheelResetTimerRef.current) clearTimeout(wheelResetTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Interactive 1:1 One-Finger Touch Swipe + Mac Trackpad Horizontal Swipe (non-passive)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !pdfDoc) return;

    let touchState: {
      x: number;
      y: number;
      t: number;
      lock: "x" | "y" | null;
      dir: "next" | "prev" | null;
      progress: number;
    } | null = null;

    const hideLiveDrag = () => {
      const ov = liveDragOverlayRef.current;
      if (ov) {
        ov.style.display = "none";
        ov.style.transform = "";
        ov.style.opacity = "1";
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (tool !== "select" || e.touches.length !== 1) return;
      const touch = e.touches[0];
      touchState = {
        x: touch.clientX,
        y: touch.clientY,
        t: performance.now(),
        lock: null,
        dir: null,
        progress: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchState || tool !== "select" || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - touchState.x;
      const dy = touch.clientY - touchState.y;

      if (!touchState.lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        const horizontalIntent = Math.abs(dx) > Math.abs(dy) * 1.05;
        if (!horizontalIntent) {
          touchState.lock = "y";
          return;
        }
        const canSwipeLeft =
          dx < 0 &&
          currentPage < totalPages &&
          (vp.scrollWidth <= vp.clientWidth + 2 ||
            vp.scrollLeft + vp.clientWidth >= vp.scrollWidth - 2);
        const canSwipeRight =
          dx > 0 &&
          currentPage > 1 &&
          (vp.scrollWidth <= vp.clientWidth + 2 || vp.scrollLeft <= 2);

        if (!canSwipeLeft && !canSwipeRight) {
          touchState.lock = "y";
          return;
        }

        touchState.lock = "x";
        touchState.dir = dx < 0 ? "next" : "prev";

        // Prepare live interactive 2-sided sheet snapshot on first horizontal move frame
        const snap = captureCurrentPageSnapshot();
        const ov = liveDragOverlayRef.current;
        const ovCanvas = liveDragCanvasRef.current;
        const ovBack = liveDragBackCanvasRef.current;
        const gloss = liveDragGlossRef.current;
        if (snap && ov && ovCanvas) {
          ovCanvas.width = snap.width;
          ovCanvas.height = snap.height;
          const ctx = ovCanvas.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, snap.width, snap.height);
            ctx.drawImage(snap, 0, 0);
          }
          if (ovBack) {
            ovBack.width = snap.width;
            ovBack.height = snap.height;
            const bCtx = ovBack.getContext("2d");
            if (bCtx) {
              bCtx.clearRect(0, 0, snap.width, snap.height);
              bCtx.drawImage(snap, 0, 0);
            }
          }
          ov.style.transformOrigin =
            touchState.dir === "next" ? "left center" : "right center";
          if (gloss) {
            gloss.className =
              touchState.dir === "next"
                ? "study-turn-gloss-next"
                : "study-turn-gloss-prev";
          }
          ov.style.display = "block";
        }
      }

      if (touchState.lock === "x") {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        const pageW = pageContainerRef.current?.clientWidth || vp.clientWidth || 360;
        const span = Math.max(180, Math.min(380, pageW * 0.78));
        const directedDx =
          touchState.dir === "next" ? Math.max(0, -dx) : Math.max(0, dx);
        const progress = Math.min(0.85, directedDx / span);
        touchState.progress = progress;

        const ov = liveDragOverlayRef.current;
        if (ov) {
          const sign = touchState.dir === "next" ? -1 : 1;
          const deg = sign * 155 * progress;
          ov.style.transform = `perspective(1800px) rotateY(${deg}deg) translateZ(4px)`;
          ov.style.opacity = "1";
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!touchState) return;
      const state = touchState;
      touchState = null;
      if (state.lock !== "x" || !state.dir) {
        hideLiveDrag();
        return;
      }
      const endTouch = e.changedTouches[0];
      const dx = endTouch ? endTouch.clientX - state.x : 0;
      const dt = Math.max(16, performance.now() - state.t);
      const velocity = Math.abs(dx) / dt;
      const committed =
        Math.abs(dx) > 40 || (Math.abs(dx) > 16 && velocity > 0.28);

      hideLiveDrag();
      window.getSelection()?.removeAllRanges();
      setSelectionDraft(null);

      if (committed) {
        if (state.dir === "next" && currentPage < totalPages) {
          goToPage(currentPage + 1, state.progress);
        } else if (state.dir === "prev" && currentPage > 1) {
          goToPage(currentPage - 1, state.progress);
        }
      }
    };

    let gestureConsumed = false;

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 3) {
        return;
      }
      const wantsNext = e.deltaX > 0;
      const atEdge =
        vp.scrollWidth <= vp.clientWidth + 2 ||
        (wantsNext
          ? vp.scrollLeft + vp.clientWidth >= vp.scrollWidth - 2
          : vp.scrollLeft <= 2);
      if (!atEdge) return;

      // Always intercept horizontal edge swipes so macOS Safari/Chrome doesn't navigate Back
      e.preventDefault();

      // Extend inertia debounce while horizontal momentum keeps firing so 1 flick = exact 1 page
      if (wheelResetTimerRef.current) clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = setTimeout(() => {
        wheelAccumRef.current = 0;
        gestureConsumed = false;
      }, 180);

      const now = performance.now();
      if (gestureConsumed || now < wheelLockUntilRef.current) return;

      wheelAccumRef.current += e.deltaX;
      if (Math.abs(wheelAccumRef.current) >= 24) {
        const goNext = wheelAccumRef.current > 0;
        wheelAccumRef.current = 0;
        gestureConsumed = true;
        wheelLockUntilRef.current = now + 1480;
        if (goNext && currentPage < totalPages) {
          goToPage(currentPage + 1);
        } else if (!goNext && currentPage > 1) {
          goToPage(currentPage - 1);
        }
      }
    };

    vp.addEventListener("touchstart", onTouchStart, { passive: true });
    vp.addEventListener("touchmove", onTouchMove, { passive: false });
    vp.addEventListener("touchend", onTouchEnd, { passive: true });
    vp.addEventListener("touchcancel", onTouchEnd, { passive: true });
    vp.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      hideLiveDrag();
      vp.removeEventListener("touchstart", onTouchStart);
      vp.removeEventListener("touchmove", onTouchMove);
      vp.removeEventListener("touchend", onTouchEnd);
      vp.removeEventListener("touchcancel", onTouchEnd);
      vp.removeEventListener("wheel", onWheel);
    };
  }, [tool, pdfDoc, currentPage, totalPages, goToPage, captureCurrentPageSnapshot]);

  // Sync browser Fullscreen exit (Esc) & Keyboard Left/Right Arrow page flipping
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        goToPage(currentPage + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goToPage(currentPage - 1);
      } else if (e.key === "Escape") {
        setIsChromeHidden(false);
        if (isFullscreen && !document.fullscreenElement) {
          setIsFullscreen(false);
        }
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [currentPage, goToPage, isFullscreen]);

  // Schedule auto-hide of all other UI panels after 3.2s when Reading mode ("select") is active
  const scheduleReadingAutoHide = useCallback(() => {
    if (autoHideTimerRef.current) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    if (
      tool !== "select" ||
      !pdfDoc ||
      isLoadingPdf ||
      searchResults.length > 0 ||
      relatedTerms.length > 0 ||
      !!selectionDraft ||
      isInteractingChromeRef.current
    ) {
      return;
    }
    autoHideTimerRef.current = setTimeout(() => {
      if (isInteractingChromeRef.current) return;
      isInteractingChromeRef.current = false;
      setIsChromeHidden(true);
    }, 3200);
  }, [tool, pdfDoc, isLoadingPdf, searchResults.length, relatedTerms.length, selectionDraft]);

  const wakeChrome = useCallback(() => {
    setIsChromeHidden(false);
    scheduleReadingAutoHide();
  }, [scheduleReadingAutoHide]);

  useEffect(() => {
    scheduleReadingAutoHide();
    return () => {
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
    };
  }, [scheduleReadingAutoHide]);

  async function toggleFullscreen() {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next) {
      setTool("select");
      setScale(1.0);
      setIsChromeHidden(true);
      setIsShelfOpen(false);
      setIsSidebarOpen(false);
      try {
        if (readerRootRef.current?.requestFullscreen && !document.fullscreenElement) {
          await readerRootRef.current.requestFullscreen();
        }
      } catch {
        // Fallback cleanly to CSS full-screen layout (e.g. iPad Safari)
      }
      viewportRef.current?.scrollTo({ top: 0 });
    } else {
      setIsChromeHidden(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
    }
  }

  // Handle text selection for highlighting
  function handleTextMouseUp() {
    if (tool !== "select") return;
    const container = pageContainerRef.current;
    const selection = window.getSelection();
    if (!container || !selection || selection.isCollapsed) {
      setSelectionDraft(null);
      return;
    }

    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (!text) {
      setSelectionDraft(null);
      return;
    }

    const range = selection.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) {
      return;
    }

    const pageRect = container.getBoundingClientRect();
    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 2 && r.height > 2
    );
    if (clientRects.length === 0) return;

    const normRects = clientRects.map((r) => ({
      x: Math.max(0, (r.left - pageRect.left) / pageRect.width),
      y: Math.max(0, (r.top - pageRect.top) / pageRect.height),
      w: Math.min(1, r.width / pageRect.width),
      h: Math.min(1, r.height / pageRect.height),
    }));

    setSelectionDraft({ text: text.slice(0, 420), rects: normRects });
  }

  function applyTextHighlight(color: HighlightColor) {
    if (!selectionDraft) return;
    const entry: TextHighlight = {
      id: makeStudyId("hl"),
      page: currentPage,
      color,
      text: selectionDraft.text,
      rects: selectionDraft.rects,
      createdAt: new Date().toISOString(),
    };
    updateBookState(
      (prev) => ({ ...prev, highlights: [entry, ...prev.highlights] }),
      true
    );
    setSelectionDraft(null);
    window.getSelection()?.removeAllRanges();
  }

  // Pointer drawing / erasing on ink layer
  function getNormPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  }

  function eraseAtPoint(pt: { x: number; y: number }) {
    const threshold = 0.025;
    let erasedSomething = false;

    const keptStrokes = bookState.strokes.filter((s) => {
      if (s.page !== currentPage) return true;
      const hit = s.pts.some(
        (p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= threshold
      );
      if (hit) erasedSomething = true;
      return !hit;
    });

    const keptHighlights = bookState.highlights.filter((h) => {
      if (h.page !== currentPage) return true;
      const hit = h.rects.some(
        (r) =>
          pt.x >= r.x - 0.005 &&
          pt.x <= r.x + r.w + 0.005 &&
          pt.y >= r.y - 0.005 &&
          pt.y <= r.y + r.h + 0.005
      );
      if (hit) erasedSomething = true;
      return !hit;
    });

    if (erasedSomething) {
      updateBookState(
        (prev) => ({
          ...prev,
          strokes: keptStrokes,
          highlights: keptHighlights,
        }),
        true
      );
    }
  }

  function handleInkPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (tool === "select") return;
    e.preventDefault();
    const pt = getNormPoint(e);

    if (tool === "eraser") {
      isDrawingRef.current = true;
      eraseAtPoint(pt);
      return;
    }

    const activeColorHex =
      tool === "highlight"
        ? HIGHLIGHT_COLORS.find((c) => c.id === highlightColor)?.hex ?? "#FACC15"
        : penColor;

    isDrawingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    activeStrokeRef.current = {
      id: makeStudyId("st"),
      page: currentPage,
      mode: tool,
      color: activeColorHex,
      width: tool === "highlight" ? 0.022 : 0.0032,
      pts: [pt],
    };
    drawInkOverlay(bookState.strokes, activeStrokeRef.current);
  }

  function handleInkPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const pt = getNormPoint(e);

    if (tool === "eraser") {
      eraseAtPoint(pt);
      return;
    }

    if (!activeStrokeRef.current) return;
    const pts = activeStrokeRef.current.pts;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.003) return;
    pts.push(pt);
    drawInkOverlay(bookState.strokes, activeStrokeRef.current);
  }

  function handleInkPointerUp() {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      updateBookState(
        (prev) => ({ ...prev, strokes: [...prev.strokes, finished] }),
        true
      );
    }
  }

  function handleUndo() {
    if (undoStates.length === 0) return;
    const last = undoStates[undoStates.length - 1];
    setUndoStates((u) => u.slice(0, -1));
    setBookState(last);
    scheduleSaveState(last);
  }

  function toggleBookmark() {
    updateBookState((prev) => {
      const exists = prev.bookmarks.includes(currentPage);
      const bookmarks = exists
        ? prev.bookmarks.filter((p) => p !== currentPage)
        : [...prev.bookmarks, currentPage].sort((a, b) => a - b);
      return { ...prev, bookmarks };
    });
  }

  // Search inside loaded PDF (cached text index + exact snippets + relatable terms/hits)
  function extractPageHeading(text: string): string {
    const trimmed = text
      .replace(/^(Boericke's New Manual of Homoeopathic Materia Medica & Repertory|Keynotes and Characteristics of Leading Remedies|Leaders in Homoeopathic Therapeutics|DR\. SHEETAL'S CLINIC DIGITAL LIBRARY)\s*/i, "")
      .trim();
    const capsMatch = trimmed.match(/\b([A-Z][A-Z\s.\-]{2,34})\b/);
    if (capsMatch) {
      const cand = capsMatch[1].trim();
      if (!/^(PAGE|CONTENTS|MATERIA MEDICA|REPERTORY|CHAPTER|INDEX)$/.test(cand)) {
        return cand;
      }
    }
    const firstSentence = trimmed.split(/[.;:]/)[0]?.trim() ?? "";
    return firstSentence.slice(0, 48);
  }

  function buildSnippets(fullText: string, queryLower: string, maxSnippets = 2): {
    snippets: SearchSnippet[];
    count: number;
  } {
    const lower = fullText.toLowerCase();
    const snippets: SearchSnippet[] = [];
    let count = 0;
    let pos = 0;
    while (pos < lower.length) {
      const idx = lower.indexOf(queryLower, pos);
      if (idx === -1) break;
      count += 1;
      if (snippets.length < maxSnippets) {
        const rawStart = Math.max(0, idx - 46);
        const start = rawStart === 0 ? 0 : fullText.indexOf(" ", rawStart) + 1 || rawStart;
        const rawEnd = Math.min(fullText.length, idx + queryLower.length + 76);
        const spaceEnd = fullText.lastIndexOf(" ", rawEnd);
        const end = spaceEnd > idx + queryLower.length ? spaceEnd : rawEnd;
        snippets.push({
          before: (start > 0 ? "..." : "") + fullText.slice(start, idx),
          match: fullText.slice(idx, idx + queryLower.length),
          after: fullText.slice(idx + queryLower.length, end) + (end < fullText.length ? "..." : ""),
        });
      }
      pos = idx + Math.max(1, queryLower.length);
    }
    return { snippets, count };
  }

  function editDistanceAtMost2(a: string, b: string): boolean {
    if (Math.abs(a.length - b.length) > 2) return false;
    const m = a.length;
    const n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const curr = [i];
      let rowMin = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr.push(val);
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > 2) return false;
      prev = curr;
    }
    return prev[n] <= 2;
  }

  async function ensureBookTextIndex(
    signal: AbortSignal,
    bookSnapshot: StudyBookMeta,
    docSnapshot: PDFDocumentProxy
  ) {
    if (pageTextIndexRef.current?.bookId === bookSnapshot.id) {
      return pageTextIndexRef.current.pages;
    }
    const cacheKey = `${bookSnapshot.id}:${docSnapshot.numPages}:${bookSnapshot.sizeLabel}`;
    const cached = await getCachedBookTextIndex(cacheKey);
    if (signal.aborted) return null;
    if (cached && cached.length === docSnapshot.numPages) {
      pageTextIndexRef.current = { bookId: bookSnapshot.id, pages: cached };
      return cached;
    }

    const pages: Array<{ page: number; text: string; lower: string; heading: string }> = [];
    for (let i = 1; i <= docSnapshot.numPages; i++) {
      if (signal.aborted) return null;
      const page = await docSnapshot.getPage(i);
      if (signal.aborted) return null;
      const content = await page.getTextContent();
      if (signal.aborted) return null;
      const rawText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      pages.push({
        page: i,
        text: rawText,
        lower: rawText.toLowerCase(),
        heading: extractPageHeading(rawText),
      });
      // Yield cleanly to the main thread so scrolling and UI stay responsive on large books
      if (i % 25 === 0) {
        await new Promise((r) => setTimeout(r, 0));
        if (signal.aborted) return null;
      }
    }
    if (signal.aborted) return null;
    pageTextIndexRef.current = { bookId: bookSnapshot.id, pages };
    void saveCachedBookTextIndex(cacheKey, pages);
    return pages;
  }

  async function runBookSearch(rawInput: string) {
    if (!pdfDoc || !selectedBook || !rawInput.trim()) return;
    indexAbortRef.current?.abort();
    const controller = new AbortController();
    indexAbortRef.current = controller;
    const gen = ++searchGenerationRef.current;
    const bookSnapshot = selectedBook;
    const docSnapshot = pdfDoc;
    const isStale = () => controller.signal.aborted || gen !== searchGenerationRef.current;

    const query = rawInput.trim().toLowerCase();
    setSearchTerm(rawInput);
    setIsSearching(true);
    setSearchResults([]);
    setRelatedTerms([]);
    setActiveSearchIdx(null);
    setIsSearchPanelMinimized(false);

    try {
      const indexedPages = await ensureBookTextIndex(controller.signal, bookSnapshot, docSnapshot);
      if (!indexedPages || isStale()) return;

      const exactHits: SearchHit[] = [];
      const exactPageSet = new Set<number>();

      // 1. Collect all exact hits with snippets and heading detection
      for (let idx = 0; idx < indexedPages.length; idx++) {
        if (idx > 0 && idx % 100 === 0) {
          await new Promise((r) => setTimeout(r, 0));
          if (isStale()) return;
        }
        const pg = indexedPages[idx];
        if (!pg.lower.includes(query)) continue;
        const { snippets, count } = buildSnippets(pg.text, query, 2);
        if (count === 0) continue;
        exactPageSet.add(pg.page);
        const isHeadingMatch = pg.heading.toLowerCase().includes(query);
        exactHits.push({
          page: pg.page,
          heading: pg.heading,
          matchCount: count,
          isHeadingMatch,
          matchKind: "exact",
          matchedTerm: rawInput.trim(),
          snippets,
        });
      }

      exactHits.sort((a, b) => {
        if (a.isHeadingMatch !== b.isHeadingMatch) return a.isHeadingMatch ? -1 : 1;
        if (a.matchCount !== b.matchCount) return b.matchCount - a.matchCount;
        return a.page - b.page;
      });

      // 2. Discover relatable words in this book (stem prefix or typo match), yielding periodically on large PDFs
      const wordPageMap = new Map<string, { display: string; pages: Set<number> }>();
      const stem =
        query.length >= 4
          ? query.slice(0, Math.min(4, query.length - 1))
          : query;

      for (let idx = 0; idx < indexedPages.length; idx++) {
        if (idx > 0 && idx % 60 === 0) {
          await new Promise((r) => setTimeout(r, 0));
          if (isStale()) return;
        }
        const pg = indexedPages[idx];
        const words = pg.text.match(/\b[A-Za-z][a-z]{3,22}\b/g);
        if (!words) continue;
        for (const w of words) {
          const wl = w.toLowerCase();
          if (wl === query || wl.includes(query)) continue;
          const isRelatable =
            (stem.length >= 3 && wl.startsWith(stem)) ||
            (query.length >= 5 && editDistanceAtMost2(query, wl));
          if (!isRelatable) continue;
          let rec = wordPageMap.get(wl);
          if (!rec) {
            rec = {
              display: w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
              pages: new Set<number>(),
            };
            wordPageMap.set(wl, rec);
          }
          rec.pages.add(pg.page);
        }
      }

      if (isStale()) return;

      const topRelatedTerms: RelatedTermHit[] = [...wordPageMap.entries()]
        .map(([, v]) => ({ term: v.display, pageCount: v.pages.size }))
        .sort((a, b) => b.pageCount - a.pageCount)
        .slice(0, 8);

      // 3. Include top relatable page hits not already in exact hits (especially remedy/heading matches)
      const relatedHits: SearchHit[] = [];
      const relatedPageSet = new Set<number>();
      for (const rel of topRelatedTerms.slice(0, 4)) {
        const relLower = rel.term.toLowerCase();
        for (let idx = 0; idx < indexedPages.length; idx++) {
          if (idx > 0 && idx % 100 === 0) {
            await new Promise((r) => setTimeout(r, 0));
            if (isStale()) return;
          }
          const pg = indexedPages[idx];
          if (exactPageSet.has(pg.page) || relatedPageSet.has(pg.page)) continue;
          if (!pg.lower.includes(relLower)) continue;
          const { snippets, count } = buildSnippets(pg.text, relLower, 1);
          if (count === 0) continue;
          const isHeadingMatch = pg.heading.toLowerCase().includes(relLower);
          if (!isHeadingMatch && relatedHits.length >= 10) continue;
          relatedPageSet.add(pg.page);
          relatedHits.push({
            page: pg.page,
            heading: pg.heading,
            matchCount: count,
            isHeadingMatch,
            matchKind: "related",
            matchedTerm: rel.term,
            snippets,
          });
        }
      }

      if (isStale()) return;

      relatedHits.sort((a, b) => {
        if (a.isHeadingMatch !== b.isHeadingMatch) return a.isHeadingMatch ? -1 : 1;
        if (a.matchCount !== b.matchCount) return b.matchCount - a.matchCount;
        return a.page - b.page;
      });

      setRelatedTerms(topRelatedTerms);
      setSearchResults([...exactHits.slice(0, 50), ...relatedHits.slice(0, 12)]);
    } finally {
      if (!isStale()) {
        setIsSearching(false);
      }
    }
  }

  async function handleSearchBook(e: React.FormEvent) {
    e.preventDefault();
    await runBookSearch(searchTerm);
  }

  // Upload custom PDF
  async function handleUploadPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const uploadTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
      const doc = await uploadTask.promise;
      const meta = await saveCustomBook(file, doc.numPages);
      uploadTask.destroy().catch(() => {});
      setCustomBooks((prev) => [...prev, meta]);
      setSelectedBook(meta);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Could not read uploaded PDF file."
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function handleRemoveCustomBook(id: string) {
    await deleteCustomBook(id);
    setCustomBooks((prev) => prev.filter((b) => b.id !== id));
    if (selectedBook?.id === id) {
      setSelectedBook(STUDY_BOOKS[0]);
    }
  }

  // Export annotated PDF with highlights, strokes, and notes baked in via pdf-lib
  async function handleExportAnnotatedPdf() {
    if (!rawPdfBytesRef.current || !selectedBook || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const doc = await PDFDocument.load(rawPdfBytesRef.current);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();

      // Bake highlights
      for (const hl of bookState.highlights) {
        const p = pages[hl.page - 1];
        if (!p) continue;
        const { width, height } = p.getSize();
        const hex =
          HIGHLIGHT_COLORS.find((c) => c.id === hl.color)?.hex ?? "#FACC15";
        const [r, g, b] = hexToRgbTuple(hex);
        for (const rect of hl.rects) {
          p.drawRectangle({
            x: rect.x * width,
            y: height - (rect.y + rect.h) * height,
            width: rect.w * width,
            height: rect.h * height,
            color: rgb(r, g, b),
            opacity: 0.34,
          });
        }
      }

      // Bake ink & highlighter strokes
      for (const st of bookState.strokes) {
        const p = pages[st.page - 1];
        if (!p || st.pts.length === 0) continue;
        const { width, height } = p.getSize();
        const [r, g, b] = hexToRgbTuple(st.color);
        const opacity = st.mode === "highlight" ? 0.35 : 0.9;
        const thickness = Math.max(1.5, st.width * width);
        if (st.pts.length === 1) {
          p.drawCircle({
            x: st.pts[0].x * width,
            y: (1 - st.pts[0].y) * height,
            size: Math.max(1, thickness * 0.5),
            color: rgb(r, g, b),
            opacity,
          });
          continue;
        }
        for (let i = 1; i < st.pts.length; i++) {
          p.drawLine({
            start: {
              x: st.pts[i - 1].x * width,
              y: (1 - st.pts[i - 1].y) * height,
            },
            end: {
              x: st.pts[i].x * width,
              y: (1 - st.pts[i].y) * height,
            },
            thickness,
            color: rgb(r, g, b),
            opacity,
          });
        }
      }

      // Bake margin notes footer badge if present (sanitize non-WinAnsi glyphs safely)
      for (const [pageKey, noteObj] of Object.entries(bookState.pageNotes)) {
        const p = pages[Number(pageKey) - 1];
        if (!p || !noteObj.content.trim()) continue;
        const { width } = p.getSize();
        const rawNote = noteObj.content.replace(/\s+/g, " ").trim();
        const safeNote = rawNote
          .replace(/[→⇒]/g, "->")
          .replace(/[←⇐]/g, "<-")
          .replace(/[—–]/g, "-")
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'")
          .replace(/₹/g, "Rs.")
          .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
          .slice(0, 95);
        const text = `Study Note: ${safeNote}`;
        p.drawRectangle({
          x: 36,
          y: 38,
          width: width - 72,
          height: 16,
          color: rgb(0.99, 0.96, 0.85),
          borderColor: rgb(0.77, 0.63, 0.35),
          borderWidth: 0.6,
        });
        p.drawText(text, {
          x: 42,
          y: 42,
          size: 8,
          font,
          color: rgb(0.1, 0.16, 0.12),
        });
      }

      const saved = await doc.save();
      const blob = new Blob([new Uint8Array(saved)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${selectedBook.id}-study-notes.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExportingPdf(false);
    }
  }

  const pageHighlights = bookState.highlights.filter((h) => h.page === currentPage);
  const currentNote = bookState.pageNotes[String(currentPage)]?.content ?? "";
  const isBookmarked = bookState.bookmarks.includes(currentPage);

  const canvasBgFilter =
    readerTheme === "night"
      ? "invert-[0.89] hue-rotate-180 contrast-[0.95]"
      : readerTheme === "sepia"
      ? "sepia-[0.26] brightness-[0.98]"
      : "";

  const viewportBgClass =
    readerTheme === "night"
      ? "bg-[#090D0B]"
      : readerTheme === "sepia"
      ? "bg-[#EAE0CA]"
      : "bg-[#EFECE6]";

  const chromeHandlers = {
    onMouseEnter: () => {
      isInteractingChromeRef.current = true;
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
    },
    onMouseLeave: () => {
      isInteractingChromeRef.current = false;
      scheduleReadingAutoHide();
    },
    onFocusCapture: () => {
      isInteractingChromeRef.current = true;
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
    },
    onBlurCapture: () => {
      isInteractingChromeRef.current = false;
      scheduleReadingAutoHide();
    },
  };

  // Pinch-to-zoom (touch 2-finger pinch + trackpad Ctrl+wheel) strictly inside fullscreen mode
  useEffect(() => {
    pinchScaleRef.current = 1;
    pinchRef.current = null;
    if (!isFullscreen) return;
    const el = viewportRef.current;
    if (!el) return;

    const clamp = (v: number) => Math.min(3, Math.max(0.6, Number(v.toFixed(3))));
    const touchDist = (t: TouchList) =>
      Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY);

    function applyScale(next: number) {
      const clamped = clamp(next);
      pinchScaleRef.current = clamped;
      setPinchState({ key: pinchKey, scale: clamped });
    }

    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      const factor = Math.exp(-e.deltaY * 0.008);
      applyScale(pinchScaleRef.current * factor);
    }

    function onTouchStart(e: TouchEvent) {
      if (e.touches.length === 2) {
        pinchRef.current = {
          startDist: touchDist(e.touches),
          startScale: pinchScaleRef.current,
        };
      }
    }

    function onTouchMove(e: TouchEvent) {
      if (e.touches.length === 2 && pinchRef.current && pinchRef.current.startDist > 0) {
        e.preventDefault();
        const ratio = touchDist(e.touches) / pinchRef.current.startDist;
        applyScale(pinchRef.current.startScale * ratio);
      }
    }

    function onTouchEnd(e: TouchEvent) {
      if (e.touches.length < 2) {
        pinchRef.current = null;
      }
    }

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [isFullscreen, pinchKey]);

  return (
    <div
      ref={readerRootRef}
      onMouseMove={(e) => {
        if (effectiveChromeHidden && e.clientY <= 36) {
          isInteractingChromeRef.current = false;
          wakeChrome();
        }
      }}
      className={`${
        isFullscreen ? "fixed inset-0 z-50" : "min-h-screen h-screen 2xl:max-w-[3200px] 2xl:mx-auto"
      } flex flex-col bg-[#FAF8F5] dark:bg-[#070908] text-[#14221B] dark:text-[#FAF8F5] overflow-hidden relative antialiased`}
    >
      {/* Fixed solid Options pill when Reading Focus / Full Screen hides chrome */}
      {!showChrome && (
        <button
          type="button"
          onClick={() => {
            if (isFullscreen) toggleFullscreen();
            else wakeChrome();
          }}
          title="Show reading controls, library & notes (or press Esc / move mouse to top)"
          aria-label="Show reading controls"
          className="fixed top-[12px] right-[12px] z-50 h-[38px] px-[14px] rounded-full bg-white dark:bg-[#111A16] hover:bg-[#FAF8F5] dark:hover:bg-[#192620] text-[#14221B] dark:text-[#FAF8F5] text-[12px] leading-none font-semibold inline-flex items-center gap-[6px] cursor-pointer shadow-[0_8px_24px_-6px_rgba(20,34,27,0.22)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.85)] border border-[#E2DDD3] dark:border-white/15 whitespace-nowrap shrink-0 transition-colors"
        >
          <SlidersHorizontal className="w-[14px] h-[14px] shrink-0 text-[#0E7C7B] dark:text-[#2DD4BF]" />
          <span>Options</span>
        </button>
      )}

      {/* Fixed solid zoom readout / reset pill when pinched in full screen */}
      {isFullscreen && pinchScale !== 1 && (
        <button
          type="button"
          onClick={() => {
            pinchScaleRef.current = 1;
            setPinchState({ key: pinchKey, scale: 1 });
          }}
          title="Reset zoom to 100%"
          aria-label={`Reset zoom from ${Math.round(pinchScale * 100)}% to 100%`}
          className="fixed bottom-[12px] right-[12px] z-50 h-[34px] px-[12px] rounded-full bg-white dark:bg-[#111A16] hover:bg-[#FAF8F5] dark:hover:bg-[#192620] text-[#14221B] dark:text-[#FAF8F5] text-[12px] leading-none font-semibold tabular-nums cursor-pointer shadow-[0_8px_24px_-6px_rgba(20,34,27,0.22)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.85)] border border-[#E2DDD3] dark:border-white/15 whitespace-nowrap shrink-0 transition-colors"
        >
          {Math.round(pinchScale * 100)}% · Reset
        </button>
      )}

      {/* Top Study Studio Bar (auto-hides in Focus / Reading Mode) */}
      {showChrome && (
        <header
          {...chromeHandlers}
          className="shrink-0 min-h-[60px] px-3 sm:px-5 py-2 border-b border-[#E8E1D5]/90 dark:border-[rgba(210,235,225,0.12)] bg-[#FFFEFB]/90 dark:bg-[#0E1613]/92 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 z-30"
        >
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/admin"
            prefetch={true}
            className="h-9 px-3 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 hover:border-[#C5A059] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Back to Patients</span>
          </Link>

          <Link
            href="/admin/repertory"
            prefetch={true}
            title="Open Vitalis — Homoeopathic Repertory"
            className="h-9 px-3 rounded-xl border border-[#0E7C7B]/25 bg-[#0E7C7B]/8 hover:bg-[#0E7C7B]/15 text-[#0A5E5D] dark:text-[#2DD4BF] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] shrink-0"
          >
            <VitalisIcon className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Vitalis</span>
          </Link>

          <button
            type="button"
            onClick={() => setIsShelfOpen((v) => !v)}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              isShelfOpen
                ? "border-[#C5A059]/60 bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583]"
                : "border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7]"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Library ({allBooks.length})</span>
          </button>

          {selectedBook && (
            <div className="hidden lg:block min-w-0">
              <h1 className="font-serif font-bold text-sm truncate text-[#14221B] dark:text-[#FAF8F5]">
                {selectedBook.shortTitle}
              </h1>
              <p className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] truncate">
                {selectedBook.author}
              </p>
            </div>
          )}
        </div>

        {/* Center Kindle Reading & Annotation Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Reader Mode Tools */}
          <div className="inline-flex items-center rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] p-0.5">
            {(
              [
                { id: "select", label: "Read / Select", icon: MousePointer2 },
                { id: "highlight", label: "Highlight", icon: Highlighter },
                { id: "pen", label: "Pen", icon: PenTool },
                { id: "eraser", label: "Erase", icon: Eraser },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTool(item.id);
                    if (item.id === "select") {
                      setScale(1.0);
                    } else {
                      setIsChromeHidden(false);
                    }
                  }}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                      : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Highlight / Pen Color Swatches */}
          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5">
            {tool === "pen"
              ? ["#0E7C7B", "#14221B", "#DC2626", "#1D4ED8"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPenColor(c)}
                    aria-label={`Pen color ${c}`}
                    className={`w-4 h-4 rounded-full border border-black/20 cursor-pointer ${
                      penColor === c ? "ring-2 ring-[#C5A059] scale-110" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))
              : HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setHighlightColor(c.id)}
                    aria-label={c.label}
                    className={`w-4 h-4 rounded-full border border-black/20 cursor-pointer ${
                      highlightColor === c.id ? "ring-2 ring-[#14221B] dark:ring-white scale-110" : ""
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
          </div>

          {/* Undo */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStates.length === 0}
            title="Undo last highlight or stroke"
            className="h-9 px-2.5 rounded-xl border border-[#E8E1D5] dark:border-white/15 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer hover:border-[#C5A059]"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          {/* Kindle Theme Switcher */}
          <div className="inline-flex items-center rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] p-0.5">
            {(
              [
                { id: "paper", label: "Paper", icon: Sun },
                { id: "sepia", label: "Sepia", icon: Coffee },
                { id: "night", label: "Night", icon: Moon },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReaderTheme(t.id)}
                  title={`${t.label} Kindle mode`}
                  className={`h-8 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                    readerTheme === t.id
                      ? "bg-[#C5A059] text-[#08170F] font-semibold"
                      : "text-[#5C6B62] dark:text-[#A3ACA7]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Bookmark, Export Edited PDF, Notes Drawer */}
        <div className="flex items-center gap-1.5">
          {saveStatus === "saving" && (
            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] font-medium mr-1">
              <Loader2 className="w-3 h-3 animate-spin" /> Saving...
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mr-1">
              <Check className="w-3 h-3" /> Saved
            </span>
          )}
          {saveStatus === "error" && (
            <button
              type="button"
              onClick={() => void persistRemoteState(bookState)}
              title={saveErrorMsg || "Cloud sync failed — click to retry"}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/12 border border-red-500/35 text-[11px] text-red-600 dark:text-red-400 font-semibold mr-1 hover:bg-red-500/20 cursor-pointer"
            >
              <span>Sync failed • Retry</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleBookmark}
            disabled={!pdfDoc}
            title={isBookmarked ? "Remove bookmark" : "Bookmark this page"}
            className={`h-9 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
              isBookmarked
                ? "border-[#C5A059] bg-[#C5A059]/20 text-[#967531] dark:text-[#E5C583]"
                : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
            }`}
          >
            {isBookmarked ? (
              <BookmarkCheck className="w-3.5 h-3.5" />
            ) : (
              <Bookmark className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleExportAnnotatedPdf}
            disabled={!pdfDoc || isExportingPdf}
            title="Download PDF with your highlights, pen marks, and page notes embedded"
            className="h-9 px-3 rounded-xl border border-[#0E7C7B]/40 bg-[#0E7C7B]/10 hover:bg-[#0E7C7B]/20 text-[#0E7C7B] dark:text-[#2DD4BF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Save Edited PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarOpen((v) => !v)}
            className={`h-9 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
              isSidebarOpen
                ? "border-[#C5A059]/60 bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583]"
                : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
            }`}
          >
            {isSidebarOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Notes</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Full Screen Kindle Reading Mode"
            className="h-9 px-2.5 rounded-xl border border-[#C5A059]/45 bg-[#C5A059]/12 hover:bg-[#C5A059]/22 text-[#82611F] dark:text-[#E5C583] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Full Screen</span>
          </button>
        </div>
      </header>
      )}

      {/* Main Workspace: Left Book Shelf + Center Kindle PDF Page + Right Study Notes */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Library Shelf */}
        {isShelfOpen && showChrome && (
          <aside
            {...chromeHandlers}
            className="w-72 sm:w-80 shrink-0 border-r border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex flex-col overflow-hidden font-sans"
          >
            <div className="p-4 border-b border-[#E8E1D5] dark:border-white/10 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="font-sans font-semibold text-[15px] tracking-tight text-[#14221B] dark:text-[#FAF8F5]">
                  Homoeopathy Library
                </h2>
                <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] mt-0.5 leading-snug">
                  Select a book to read, highlight & take notes
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                onChange={handleUploadPdf}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Add your own purchased/personal study PDF"
                className="h-8 px-2.5 rounded-xl bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Upload className="w-3 h-3" />
                <span>Add PDF</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {allBooks.map((book) => {
                const active = selectedBook?.id === book.id;
                return (
                  <div
                    key={book.id}
                    className={`rounded-2xl border p-3.5 transition-all cursor-pointer ${
                      active
                        ? "border-[#C5A059] bg-white dark:bg-[#111814] shadow-md"
                        : "border-[#E8E1D5] dark:border-white/10 bg-white/70 dark:bg-white/[0.025] hover:border-[#C5A059]/50"
                    }`}
                    onClick={() => setSelectedBook(book)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-block text-[10px] font-medium text-[#5C6B62] dark:text-[#98A39D] border border-[#E8E1D5] dark:border-white/10 rounded-full px-2 py-0.5">
                        {book.category}
                      </span>
                      {book.isCustom && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCustomBook(book.id);
                          }}
                          className="text-red-500 hover:text-red-600 p-0.5 cursor-pointer"
                          title="Remove uploaded PDF"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <h3 className="font-sans font-semibold text-[14px] mt-2 text-[#14221B] dark:text-[#FAF8F5] leading-snug tracking-normal">
                      {book.title}
                    </h3>
                    <p className="text-xs font-medium text-[#4D5C53] dark:text-[#B8C2BC] mt-1">
                      {book.author}
                    </p>
                    <p className="text-[11px] text-[#5C6B62] dark:text-[#98A39D] mt-1.5 line-clamp-2 leading-relaxed">
                      {book.description}
                    </p>
                    <div className="mt-2.5 pt-2 border-t border-[#E8E1D5]/60 dark:border-white/5 flex items-center justify-between text-[11px] font-medium text-[#5C6B62] dark:text-[#A3ACA7]">
                      <span>{book.pages} pages</span>
                      <span>{book.sizeLabel} PDF</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Reader Viewport */}
        <main className={`flex-1 min-w-0 flex flex-col ${viewportBgClass} relative`}>
          {/* Page Pagination + Search Strip */}
          {showChrome && (
            <div
              {...chromeHandlers}
              className="shrink-0 px-3 sm:px-4 py-2 border-b border-black/10 dark:border-white/10 bg-white/75 dark:bg-[#0D1310]/85 backdrop-blur-md flex flex-wrap items-center justify-between gap-2"
            >
            {/* Page Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1 || !pdfDoc}
                aria-label="Previous page"
                className="h-8 w-8 rounded-lg border border-[#E8E1D5] dark:border-white/15 flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = parseInt(pageInput, 10);
                  if (!isNaN(num)) goToPage(num);
                }}
                className="flex items-center gap-1 text-xs"
              >
                <span className="text-[#5C6B62] dark:text-[#A3ACA7] hidden sm:inline">Page</span>
                <input
                  type="text"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  className="w-12 h-8 text-center rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-xs font-semibold"
                />
                <span className="text-[#5C6B62] dark:text-[#A3ACA7]">
                  / {totalPages || "..."}
                </span>
              </form>

              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages || !pdfDoc}
                aria-label="Next page"
                className="h-8 w-8 rounded-lg border border-[#E8E1D5] dark:border-white/15 flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className="ml-2 inline-flex items-center rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908]">
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
                  aria-label="Zoom out PDF"
                  className="h-8 w-7 flex items-center justify-center cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-semibold">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))}
                  aria-label="Zoom in PDF"
                  className="h-8 w-7 flex items-center justify-center cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Search Book Input */}
            <form onSubmit={handleSearchBook} className="flex items-center gap-1.5 flex-1 min-w-0 max-w-sm">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#C5A059] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search book text..."
                  aria-label="Search inside current book"
                  className="w-full h-8 pl-8 pr-7 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
                />
                {(searchTerm || searchResults.length > 0 || relatedTerms.length > 0) && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    title="Clear search"
                    onClick={() => {
                      setSearchTerm("");
                      setSearchResults([]);
                      setRelatedTerms([]);
                      setActiveSearchIdx(null);
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[#5C6B62] hover:text-[#14221B] dark:text-[#A3ACA7] dark:hover:text-[#FAF8F5] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!pdfDoc || isSearching}
                className="h-8 px-2.5 rounded-lg bg-[#0E7C7B] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-45"
              >
                {isSearching ? "..." : "Find"}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? "Exit Full Screen" : "Full Screen Kindle Mode"}
                aria-label={isFullscreen ? "Exit Full Screen" : "Enter Full Screen"}
                className={`h-8 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                  isFullscreen
                    ? "border-[#C5A059] bg-[#C5A059] text-[#08170F]"
                    : "border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#C5A059]"
                }`}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Exit Full</span>
                  </>
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </form>
            </div>
          )}

          {/* Rich Search & Relatable Data List */}
          {(searchResults.length > 0 || relatedTerms.length > 0) && (
            <div className="shrink-0 border-b border-[#C5A059]/30 bg-[#FFFDF8] dark:bg-[#111613] shadow-sm">
              {/* Summary & Stepper Bar */}
              <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E1D5]/70 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#14221B] dark:text-[#FAF8F5]">
                    Searched Data ({searchResults.filter((r) => r.matchKind === "exact").length})
                  </span>
                  {searchResults.some((r) => r.matchKind === "related") && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF] border border-[#0E7C7B]/25">
                      + Relatable ({searchResults.filter((r) => r.matchKind === "related").length})
                    </span>
                  )}
                  {relatedTerms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 ml-1">
                      <span className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">Related:</span>
                      {relatedTerms.slice(0, 5).map((rel) => (
                        <button
                          key={rel.term}
                          type="button"
                          onClick={() => runBookSearch(rel.term)}
                          className="px-2 py-0.5 rounded-full text-[11px] font-medium border border-[#C5A059]/35 bg-[#C5A059]/10 hover:bg-[#C5A059]/22 text-[#82611F] dark:text-[#E5C583] cursor-pointer transition-colors"
                        >
                          {rel.term} ({rel.pageCount})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 ml-auto">
                  {searchResults.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const prevIdx =
                            activeSearchIdx === null || activeSearchIdx <= 0
                              ? searchResults.length - 1
                              : activeSearchIdx - 1;
                          setActiveSearchIdx(prevIdx);
                          goToPage(searchResults[prevIdx].page);
                        }}
                        className="h-7 px-2 rounded-md border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5 text-[11px] font-medium hover:border-[#C5A059] cursor-pointer"
                        title="Previous match"
                      >
                        Prev
                      </button>
                      <span className="text-[11px] tabular-nums text-[#5C6B62] dark:text-[#A3ACA7] px-1">
                        {activeSearchIdx !== null ? `${activeSearchIdx + 1} / ${searchResults.length}` : `${searchResults.length} hits`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextIdx =
                            activeSearchIdx === null || activeSearchIdx >= searchResults.length - 1
                              ? 0
                              : activeSearchIdx + 1;
                          setActiveSearchIdx(nextIdx);
                          goToPage(searchResults[nextIdx].page);
                        }}
                        className="h-7 px-2 rounded-md border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5 text-[11px] font-medium hover:border-[#C5A059] cursor-pointer"
                        title="Next match"
                      >
                        Next
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsSearchPanelMinimized((v) => !v)}
                    className="h-7 px-2 rounded-md border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5 text-[11px] font-medium hover:border-[#C5A059] cursor-pointer"
                  >
                    {isSearchPanelMinimized ? "Show List" : "Hide List"}
                  </button>
                  <button
                    type="button"
                    aria-label="Close search results"
                    onClick={() => {
                      setSearchResults([]);
                      setRelatedTerms([]);
                      setActiveSearchIdx(null);
                    }}
                    className="p-1 text-[#5C6B62] hover:text-red-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Scrollable List of Context Snippets (No blind page clicking) */}
              {!isSearchPanelMinimized && searchResults.length > 0 && (
                <div className="max-h-60 overflow-y-auto divide-y divide-[#E8E1D5]/60 dark:divide-white/5">
                  {searchResults.map((hit, idx) => {
                    const isSelected = activeSearchIdx === idx;
                    return (
                      <button
                        key={`${hit.matchKind}-${hit.page}-${idx}`}
                        type="button"
                        onClick={() => {
                          setActiveSearchIdx(idx);
                          goToPage(hit.page);
                        }}
                        className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer flex flex-col gap-1 ${
                          isSelected
                            ? "bg-[#C5A059]/14 dark:bg-[#C5A059]/18"
                            : "hover:bg-[#FAF6EC] dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                            <span className="font-serif font-bold text-xs text-[#14221B] dark:text-[#FAF8F5] truncate">
                              {hit.heading || `Page ${hit.page}`}
                            </span>
                            {hit.matchKind === "related" ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF]">
                                Relatable: {hit.matchedTerm}
                              </span>
                            ) : hit.isHeadingMatch ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#C5A059]/20 text-[#82611F] dark:text-[#E5C583]">
                                Main Heading
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[11px] whitespace-nowrap">
                            <span className="text-[#5C6B62] dark:text-[#A3ACA7] whitespace-nowrap">
                              {hit.matchCount} {hit.matchCount === 1 ? "match" : "matches"}
                            </span>
                            <span className="px-2 py-0.5 rounded-md font-semibold bg-white dark:bg-white/10 border border-[#E8E1D5] dark:border-white/15 text-[#14221B] dark:text-[#FAF8F5] tabular-nums whitespace-nowrap shrink-0">
                              Page {hit.page}
                            </span>
                          </div>
                        </div>
                        <div className="space-y-0.5 text-xs text-[#4D5C53] dark:text-[#B8C2BC] leading-relaxed">
                          {hit.snippets.map((sn, sIdx) => (
                            <p key={sIdx} className="line-clamp-2">
                              {sn.before}
                              <mark className="px-0.5 rounded bg-amber-200/85 dark:bg-amber-400/35 text-[#14221B] dark:text-[#FAF8F5] font-semibold">
                                {sn.match}
                              </mark>
                              {sn.after}
                            </p>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Selection Highlight Action Bar */}
          {selectionDraft && (
            <div className="shrink-0 px-4 py-2 bg-[#0D2820] text-[#FAF8F5] flex flex-wrap items-center justify-between gap-2 text-xs shadow-md z-20">
              <span className="truncate max-w-md italic">
                &ldquo;{selectionDraft.text}&rdquo;
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#E5C583] font-semibold">Highlight:</span>
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => applyTextHighlight(c.id)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#08170F] cursor-pointer"
                    style={{ backgroundColor: c.hex }}
                  >
                    {c.label.split(" ")[0]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectionDraft(null)}
                  className="p-1 text-white/70 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Viewport Wrapper: Anchors Kindle Edge Tap Buttons cleanly while inner area scrolls */}
          <div className="relative flex-1 flex overflow-hidden study-book-stage">
            {/* Left & Right Floating Kindle Edge Page-Flip Buttons (hidden cleanly in Deep Focus mode) */}
            {showChrome && pdfDoc && currentPage > 1 && (
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                aria-label="Flip to previous page"
                title="Previous Page (or press Left Arrow / Swipe Right)"
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-30 h-28 w-11 rounded-2xl flex items-center justify-center bg-black/15 hover:bg-black/30 dark:bg-white/10 dark:hover:bg-white/25 backdrop-blur-md text-white shadow-lg border border-white/15 opacity-70 hover:opacity-100 active:scale-95 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {showChrome && pdfDoc && currentPage < totalPages && (
              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                aria-label="Flip to next page"
                title="Next Page (or press Right Arrow / Swipe Left)"
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-30 h-28 w-11 rounded-2xl flex items-center justify-center bg-black/15 hover:bg-black/30 dark:bg-white/10 dark:hover:bg-white/25 backdrop-blur-md text-white shadow-lg border border-white/15 opacity-70 hover:opacity-100 active:scale-95 transition-all cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}

            {/* Scrollable PDF Page Container with 1:1 One-Finger & Trackpad Swipe */}
            <div
              ref={viewportRef}
              onClick={(e) => {
                if (effectiveChromeHidden && e.target === viewportRef.current) {
                  wakeChrome();
                }
              }}
              className={`study-viewport-scroll flex-1 overflow-auto flex justify-center items-start relative ${
                showChrome ? "p-4 sm:p-6" : isFullscreen ? "p-0" : "p-0.5 sm:p-1"
              }`}
            >
              {isLoadingPdf ? (
                <div className="m-auto flex flex-col items-center gap-3 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-[#C5A059]" />
                  <p className="text-sm font-medium">Opening study book...</p>
                </div>
              ) : pdfError ? (
                <div className="m-auto max-w-md p-5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-sm text-red-700 dark:text-red-300">
                  {pdfError}
                </div>
              ) : (
                <div
                  ref={pageContainerRef}
                  onMouseUp={handleTextMouseUp}
                  onTouchEnd={handleTextMouseUp}
                  style={
                    isFullscreen && pinchScale !== 1
                      ? {
                          transform: `scale(${pinchScale})`,
                          transformOrigin: "top center",
                        }
                      : undefined
                  }
                  className={`relative my-auto bg-white select-none shrink-0 ${
                    isFullscreen ? "shadow-none" : "shadow-[0_12px_40px_rgba(0,0,0,0.22)] rounded-sm"
                  }`}
                >
                  {/* 1. PDF Raster Canvas */}
                  <canvas
                    ref={pdfCanvasRef}
                    className={`block pointer-events-none ${canvasBgFilter}`}
                  />

                  {/* 2. Saved Text Selection Highlight Rectangles */}
                  <div className="absolute inset-0 pointer-events-none z-10">
                    {pageHighlights.map((hl) => {
                      const colorDef =
                        HIGHLIGHT_COLORS.find((c) => c.id === hl.color) ?? HIGHLIGHT_COLORS[0];
                      return hl.rects.map((r, i) => (
                        <div
                          key={`${hl.id}-${i}`}
                          style={{
                            left: `${r.x * 100}%`,
                            top: `${r.y * 100}%`,
                            width: `${r.w * 100}%`,
                            height: `${r.h * 100}%`,
                            backgroundColor: colorDef.rgba,
                          }}
                          className="absolute rounded-[2px] mix-blend-multiply dark:mix-blend-normal"
                        />
                      ));
                    })}
                  </div>

                  {/* 3. Selectable TextLayer (active in Read / Select mode) */}
                  <div
                    ref={textLayerRef}
                    className={`study-text-layer z-20 ${
                      tool === "select" ? "pointer-events-auto" : "pointer-events-none"
                    }`}
                  />

                  {/* 4. Freehand Highlighter / Ink Annotation Canvas */}
                  <canvas
                    ref={inkCanvasRef}
                    onPointerDown={handleInkPointerDown}
                    onPointerMove={handleInkPointerMove}
                    onPointerUp={handleInkPointerUp}
                    onPointerCancel={handleInkPointerUp}
                    style={{ touchAction: tool === "select" ? "auto" : "none" }}
                    className={`absolute inset-0 z-30 ${
                      tool === "select"
                        ? "pointer-events-none"
                        : tool === "eraser"
                        ? "cursor-cell pointer-events-auto"
                        : "cursor-crosshair pointer-events-auto"
                    }`}
                  />

                  {/* 5. Dual-Layer 2-Sided 3D Book Page Leaf (0deg -> ±180deg) */}
                  {flipAnim && (
                    <>
                      <div
                        key={`veil-${flipAnim.seq}`}
                        ref={underneathVeilRef}
                        aria-hidden="true"
                        className="study-underneath-veil z-35"
                      />
                      <div
                        key={`flip-${flipAnim.seq}`}
                        ref={flipSheetElRef}
                        aria-hidden="true"
                        className="study-turn-leaf absolute inset-0 z-40 pointer-events-none"
                      >
                        {/* Front of turning sheet */}
                        <div className="study-turn-face-front bg-white">
                          <canvas
                            ref={flipSheetCanvasRef}
                            className={`block w-full h-full ${canvasBgFilter}`}
                          />
                          <div
                            className={
                              flipAnim.dir === "next"
                                ? "study-turn-gloss-next"
                                : "study-turn-gloss-prev"
                            }
                          />
                        </div>
                        {/* Warm paper reverse face visible past 90deg */}
                        <div
                          className={`study-turn-face-back ${
                            readerTheme === "night"
                              ? "bg-[#151B18]"
                              : readerTheme === "sepia"
                              ? "bg-[#F3E9D2]"
                              : "bg-[#FAF7F0]"
                          }`}
                        >
                          <canvas
                            ref={flipBackCanvasRef}
                            className={`block w-full h-full opacity-[0.12] -scale-x-100 ${canvasBgFilter}`}
                          />
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                flipAnim.dir === "next"
                                  ? "linear-gradient(to left, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.03) 26%, rgba(255,255,255,0.12) 100%)"
                                  : "linear-gradient(to right, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.03) 26%, rgba(255,255,255,0.12) 100%)",
                            }}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* 6. Real-Time 1:1 Finger Drag 2-Sided Leaf Overlay */}
                  <div
                    ref={liveDragOverlayRef}
                    aria-hidden="true"
                    style={{ display: "none" }}
                    className="study-turn-leaf absolute inset-0 z-40 pointer-events-none"
                  >
                    <div className="study-turn-face-front bg-white">
                      <canvas
                        ref={liveDragCanvasRef}
                        className={`block w-full h-full ${canvasBgFilter}`}
                      />
                      <div ref={liveDragGlossRef} className="study-turn-gloss-next" />
                    </div>
                    <div
                      className={`study-turn-face-back ${
                        readerTheme === "night"
                          ? "bg-[#151B18]"
                          : readerTheme === "sepia"
                          ? "bg-[#F3E9D2]"
                          : "bg-[#FAF7F0]"
                      }`}
                    >
                      <canvas
                        ref={liveDragBackCanvasRef}
                        className={`block w-full h-full opacity-[0.12] -scale-x-100 ${canvasBgFilter}`}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Right Collapsible Notes, Highlights & Bookmarks Drawer */}
        {isSidebarOpen && showChrome && (
          <aside
            {...chromeHandlers}
            className="w-72 sm:w-80 shrink-0 border-l border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex flex-col overflow-hidden"
          >
            <div className="p-2.5 border-b border-[#E8E1D5] dark:border-white/10 grid grid-cols-3 gap-1">
              {(
                [
                  { id: "notes", label: "Notes", icon: StickyNote },
                  {
                    id: "highlights",
                    label: `Highlights (${bookState.highlights.length})`,
                    icon: Highlighter,
                  },
                  {
                    id: "bookmarks",
                    label: `Saved (${bookState.bookmarks.length})`,
                    icon: Bookmark,
                  },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSidebarTab(t.id)}
                    className={`py-1.5 px-1.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      sidebarTab === t.id
                        ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                        : "text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {sidebarTab === "notes" && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059]">
                        Study Notes — Page {currentPage}
                      </span>
                    </div>
                    <textarea
                      rows={10}
                      value={currentNote}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateBookState((prev) => ({
                          ...prev,
                          pageNotes: {
                            ...prev.pageNotes,
                            [String(currentPage)]: {
                              page: currentPage,
                              content: val,
                              updatedAt: new Date().toISOString(),
                            },
                          },
                        }));
                      }}
                      placeholder="Write your study summary, keynote comparison, or clinical pearl for this page... (auto-saved)"
                      className="w-full p-3 rounded-2xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-xs leading-relaxed text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059] resize-y"
                    />
                  </div>

                  <div className="p-3 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white/70 dark:bg-white/[0.02] text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] space-y-1.5">
                    <p className="font-semibold text-[#14221B] dark:text-[#FAF8F5]">
                      Quick Study Tips:
                    </p>
                    <p>• Use <strong>Read / Select</strong> to drag-highlight exact sentences.</p>
                    <p>• Switch to <strong>Highlight</strong> or <strong>Pen</strong> to underline or sketch directly with stylus/mouse.</p>
                    <p>• Click <strong>Save Edited PDF</strong> anytime to export a PDF containing all your highlights & notes.</p>
                  </div>
                </>
              )}

              {sidebarTab === "highlights" && (
                <div className="space-y-2">
                  {bookState.highlights.length === 0 ? (
                    <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] text-center py-8">
                      No text highlights yet. In <strong>Read / Select</strong> mode, select any passage on the PDF to highlight it.
                    </p>
                  ) : (
                    bookState.highlights.map((hl) => {
                      const hex =
                        HIGHLIGHT_COLORS.find((c) => c.id === hl.color)?.hex ?? "#FACC15";
                      return (
                        <div
                          key={hl.id}
                          className="rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/[0.03] p-2.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => goToPage(hl.page)}
                              className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: hex }}
                              />
                              Page {hl.page}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBookState(
                                  (prev) => ({
                                    ...prev,
                                    highlights: prev.highlights.filter(
                                      (item) => item.id !== hl.id
                                    ),
                                  }),
                                  true
                                )
                              }
                              className="text-[#5C6B62] hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p
                            onClick={() => goToPage(hl.page)}
                            className="text-[11px] leading-relaxed text-[#14221B] dark:text-[#FAF8F5] cursor-pointer"
                          >
                            &ldquo;{hl.text}&rdquo;
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {sidebarTab === "bookmarks" && (
                <div className="space-y-2">
                  {bookState.bookmarks.length === 0 ? (
                    <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] text-center py-8">
                      No bookmarked pages yet. Tap the bookmark icon in the top bar while reading.
                    </p>
                  ) : (
                    bookState.bookmarks.map((page) => (
                      <div
                        key={page}
                        className="flex items-center justify-between rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => goToPage(page)}
                          className="font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:text-[#C5A059] cursor-pointer"
                        >
                          Page {page}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBookState((prev) => ({
                              ...prev,
                              bookmarks: prev.bookmarks.filter((p) => p !== page),
                            }))
                          }
                          className="text-[#5C6B62] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
