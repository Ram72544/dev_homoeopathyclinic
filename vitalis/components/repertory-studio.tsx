"use client";

import { memo, useState, useEffect, useCallback, useMemo, useRef, useTransition, useDeferredValue } from "react";
import Link from "next/link";
import { VitalisIcon } from "@/components/ui/vitalis-icon";
import {
  ArrowLeft,
  BookOpen,
  Search,
  X,
  Plus,
  Check,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Grid3x3,
  Trash2,
  ShieldAlert,
  FileText,
  UserPlus,
  Loader2,
  Layers,
  FlaskConical,
} from "lucide-react";
import type {
  AnalyzedRemedyColumn,
  CaseClipboard,
  ClinicalSection,
  ClipboardRubricItem,
  DifferentialRemedyEntry,
  MmSearchHit,
  PhilosophySearchHit,
  PolarityPairSuggestion,
  RemedyKingdom,
  RemedyMiasm,
  RemedyRelationshipGraph,
  RemedyThermal,
  RepertoryAnalysisStrategy,
  RepertoryChapter,
  RepertoryRemedy,
  RepertoryRubricNode,
  RepertoryStats,
} from "@vitalis/lib/repertory-types";
import type { PatientRecord } from "@/lib/patient-types";
import { getLocalDateISO } from "@/lib/local-date";
import { ChaptersPanel } from "./chapters-panel";

const CLIPBOARDS_STORAGE_KEY = "vitalis_repertory_clipboards_v2";
const MAX_CLIENT_CACHE = 40;

interface CachedBranchEntry {
  ancestors: Array<{ id: number; path: string }>;
  items: RepertoryRubricNode[];
  total: number;
  offset: number;
}

type CachedSearchEntry =
  | { mode: "philosophy"; items: PhilosophySearchHit[] }
  | { mode: "mm"; items: MmSearchHit[] }
  | { mode: "rubric"; items: RepertoryRubricNode[]; totalMatches: number };

function setBoundedCache<K, V>(map: Map<K, V>, key: K, val: V) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > MAX_CLIENT_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

interface RubricCardProps {
  node: RepertoryRubricNode;
  inClipboard: boolean;
  hasActiveSearch: boolean;
  leftFontLevel: 0 | 1 | 2 | 3;
  onOpenSubRubrics: (node: RepertoryRubricNode) => void;
  onJumpCrossRef: (targetChapterId: number, targetPath: string) => void;
  onInspectRemedy: (opts: { remedyId: number; abbrev: string }) => void;
  onToggleClipboard: (node: RepertoryRubricNode) => void;
}

const RubricCard = memo(function RubricCard({
  node,
  inClipboard,
  hasActiveSearch,
  leftFontLevel,
  onOpenSubRubrics,
  onJumpCrossRef,
  onInspectRemedy,
  onToggleClipboard,
}: RubricCardProps) {
  return (
    <div
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 96px" }}
      className={`transition-colors ${
        leftFontLevel >= 2 ? "p-4 sm:px-5" : "p-3 sm:px-4"
      } ${
        inClipboard
          ? "bg-[#C5A059]/[0.08] dark:bg-[#C5A059]/[0.08]"
          : "hover:bg-[#FAF8F5] dark:hover:bg-white/[0.02]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center flex-wrap gap-1.5">
            {node.isMother && node.childCount > 0 && (
              <button
                type="button"
                onClick={() => onOpenSubRubrics(node)}
                title={`Open ${node.childCount} sub-rubrics`}
                className="px-1.5 py-0.5 rounded-md bg-[#0E7C7B]/12 hover:bg-[#0E7C7B]/25 text-[#0E7C7B] dark:text-[#2DD4BF] text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>+{node.childCount}</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
            <span
              className={`font-semibold text-[#14221B] dark:text-[#FAF8F5] leading-snug ${
                leftFontLevel === 0
                  ? "text-[13px]"
                  : leftFontLevel === 1
                  ? "text-[15px]"
                  : leftFontLevel === 2
                  ? "text-[17px]"
                  : "text-[19px]"
              }`}
            >
              {hasActiveSearch ? node.fullpath : node.path}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[#5C6B62] dark:text-[#A3ACA7]">
              {node.remedyCount} rem
            </span>
            {node.crossRef && (
              <button
                type="button"
                onClick={() =>
                  onJumpCrossRef(node.crossRef!.targetChapterId, node.crossRef!.targetPath)
                }
                title={`Jump to ${node.crossRef.targetPath}`}
                className="text-[10px] px-1.5 py-0.5 rounded-md bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25 font-semibold hover:bg-sky-500/20 cursor-pointer"
              >
                → {node.crossRef.label}
              </button>
            )}
          </div>

          {/* Authentic Grade-Formatted Remedy List */}
          {node.remedies.length > 0 && (
            <div
              className={`mt-1.5 flex flex-wrap gap-x-2 gap-y-1 leading-relaxed ${
                leftFontLevel === 0
                  ? "text-[11px]"
                  : leftFontLevel === 1
                  ? "text-[12.5px]"
                  : leftFontLevel === 2
                  ? "text-[14px]"
                  : "text-[15.5px]"
              }`}
            >
              {node.remedies.map((r) => (
                <button
                  key={r.remedyId}
                  type="button"
                  onClick={() =>
                    onInspectRemedy({
                      remedyId: r.remedyId,
                      abbrev: r.abbrev,
                    })
                  }
                  title={`${r.name} (Grade ${r.grade}) — click to view Vitalis Clinical Profile`}
                  className={`hover:underline cursor-pointer transition-colors ${
                    r.grade >= 4
                      ? "font-extrabold uppercase underline decoration-2 text-red-700 dark:text-red-300"
                      : r.grade === 3
                      ? "font-extrabold uppercase text-[#B91C1C] dark:text-[#FCA5A5]"
                      : r.grade === 2
                      ? "italic font-semibold text-[#0E7C7B] dark:text-[#2DD4BF]"
                      : "text-[#4D5C53] dark:text-[#A3ACA7]"
                  }`}
                >
                  {r.grade === 3 ? r.abbrev.toUpperCase() : r.abbrev}
                </button>
              ))}
              {node.remedyCount > node.remedies.length && (
                <span className="text-[10px] text-[#5C6B62] dark:text-[#808A85]">
                  +{node.remedyCount - node.remedies.length} more
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleClipboard(node)}
          disabled={node.remedyCount === 0}
          title={
            inClipboard
              ? "Remove rubric from active clipboard"
              : "Add rubric to repertorization clipboard"
          }
          className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-30 transition-colors ${
            inClipboard
              ? "bg-[#0E7C7B] text-white"
              : "border border-[#C5A059]/60 bg-[#C5A059]/12 hover:bg-[#C5A059] text-[#82611F] dark:text-[#E5C583] hover:text-[#08170F]"
          }`}
        >
          {inClipboard ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Added</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Take</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
});

function renderHighlightedClinicalText(text: string) {
  // Parse *italicized keynotes* safely into highlighted spans
  const parts = text.split(/(\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em
          key={idx}
          className="italic font-semibold text-[#0E7C7B] dark:text-[#2DD4BF] not-italic"
        >
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function defaultClipboards(): CaseClipboard[] {
  return [
    {
      id: "cb-mentals",
      name: "Clipboard 1 • Mentals & Generals",
      items: [],
    },
    {
      id: "cb-particulars",
      name: "Clipboard 2 • Particulars & Modalities",
      items: [],
    },
  ];
}

export function RepertoryStudio() {
  const [stats, setStats] = useState<RepertoryStats | null>(null);
  const [chapters, setChapters] = useState<RepertoryChapter[]>([]);
  const [availableKingdoms, setAvailableKingdoms] = useState<RemedyKingdom[]>([]);
  const [allRemedies, setAllRemedies] = useState<RepertoryRemedy[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<number>(0);
  const [motherId, setMotherId] = useState<number>(0);
  const [ancestors, setAncestors] = useState<Array<{ id: number; path: string }>>([]);
  const [branchRubrics, setBranchRubrics] = useState<RepertoryRubricNode[]>([]);
  const [searchRubricResults, setSearchRubricResults] = useState<RepertoryRubricNode[]>([]);
  const [totalInBranch, setTotalInBranch] = useState<number>(0);
  const [branchOffset, setBranchOffset] = useState<number>(0);
  const [isLoadingTree, setIsLoadingTree] = useState<boolean>(true);
  const [treeError, setTreeError] = useState<string | null>(null);

  // Search & filters
  const [searchMode, setSearchMode] = useState<"rubric" | "mm" | "philosophy">("rubric");
  const [philHits, setPhilHits] = useState<PhilosophySearchHit[]>([]);
  const [expandedPhilId, setExpandedPhilId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchTerms, setSearchTerms] = useState<string[]>([]);
  const [searchMatchMode, setSearchMatchMode] = useState<"or" | "and">("or");
  const [searchChapterId, setSearchChapterId] = useState<number>(0);
  const [filterRemedyQuery, setFilterRemedyQuery] = useState<string>("");
  const [filterRemedyId, setFilterRemedyId] = useState<number>(0);
  const [minGradeFilter, setMinGradeFilter] = useState<1 | 2 | 3>(1);
  const [kingdomFilter, setKingdomFilter] = useState<RemedyKingdom | "all">("all");
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [periodicRowFilter, setPeriodicRowFilter] = useState<string>("all");
  const [thermalFilter, setThermalFilter] = useState<RemedyThermal | "all">("all");
  const [miasmFilter, setMiasmFilter] = useState<RemedyMiasm | "all">("all");
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetryNonce, setSearchRetryNonce] = useState<number>(0);
  const [searchTotal, setSearchTotal] = useState<number>(0);
  const [mmHits, setMmHits] = useState<MmSearchHit[]>([]);
  const [isPendingUi, startUiTransition] = useTransition();
  const deferredRemedyQuery = useDeferredValue(filterRemedyQuery);

  // Workspace Readability & Layout Preferences
  const [leftFontLevel, setLeftFontLevel] = useState<0 | 1 | 2 | 3>(0);
  const [mmFontLevel, setMmFontLevel] = useState<0 | 1 | 2 | 3>(1);
  const [isLeftExpanded, setIsLeftExpanded] = useState<boolean>(false);
  const [isMmExpanded, setIsMmExpanded] = useState<boolean>(false);
  const [isChaptersOpen, setIsChaptersOpen] = useState<boolean>(true);
  const [colPcts, setColPcts] = useState<{ chapters: number; matrix: number; mm: number }>({
    chapters: 14,
    matrix: 29,
    mm: 27,
  });
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [remedyViewMode, setRemedyViewMode] = useState<"stack" | "matrix">("stack");

  function startColumnResize(target: "chapters" | "matrix" | "mm") {
    return (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const el = workspaceRef.current;
      if (!el) return;
      const startX = e.clientX;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const startPcts = { ...colPcts };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMove = (ev: PointerEvent) => {
        const deltaPct = ((ev.clientX - startX) / rect.width) * 100;
        if (target === "chapters") {
          const next = Math.min(24, Math.max(9, startPcts.chapters + deltaPct));
          setColPcts((prev) => ({ ...prev, chapters: Number(next.toFixed(2)) }));
        } else if (target === "matrix") {
          // Dragging right edge of Rubrics shrinks/grows Matrix while keeping Rubrics >= 18%
          const maxMatrix = 100 - startPcts.chapters - startPcts.mm - 18;
          const next = Math.min(Math.max(20, maxMatrix), Math.max(18, startPcts.matrix - deltaPct));
          setColPcts((prev) => ({ ...prev, matrix: Number(next.toFixed(2)) }));
        } else if (target === "mm") {
          // Dragging left edge of MM grows MM leftwards
          const maxMm = 100 - (isChaptersOpen ? startPcts.chapters : 0) - startPcts.matrix - 16;
          const next = Math.min(Math.max(24, maxMm), Math.max(18, startPcts.mm - deltaPct));
          setColPcts((prev) => ({ ...prev, mm: Number(next.toFixed(2)) }));
        }
      };

      const onUp = () => {
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    };
  }

  function toggleWidenMm() {
    const next = !isMmExpanded;
    setIsMmExpanded(next);
    if (next) {
      setIsLeftExpanded(false);
      setColPcts((prev) => ({
        chapters: Math.min(prev.chapters, 12),
        matrix: Math.min(prev.matrix, 24),
        mm: 44,
      }));
    } else {
      setColPcts({ chapters: 14, matrix: 29, mm: 27 });
    }
  }

  function toggleWidenLeft() {
    const next = !isLeftExpanded;
    setIsLeftExpanded(next);
    if (next) {
      setIsMmExpanded(false);
      setColPcts((prev) => ({
        chapters: prev.chapters,
        matrix: 23,
        mm: 21,
      }));
    } else {
      setColPcts({ chapters: 14, matrix: 29, mm: 27 });
    }
  }

  // Clipboards & Repertorization Matrix
  const [clipboards, setClipboards] = useState<CaseClipboard[]>(defaultClipboards);
  const [activeClipboardId, setActiveClipboardId] = useState<string>("cb-mentals");
  const [combineAllClipboards, setCombineAllClipboards] = useState<boolean>(true);
  const [strategy, setStrategy] = useState<RepertoryAnalysisStrategy>("totality");
  const [minCovered, setMinCovered] = useState<number>(1);
  const [matrixResults, setMatrixResults] = useState<AnalyzedRemedyColumn[]>([]);
  const [matrixPolarities, setMatrixPolarities] = useState<PolarityPairSuggestion[]>([]);
  const [availableMatrixFamilies, setAvailableMatrixFamilies] = useState<string[]>([]);
  const [totalMatrixCandidates, setTotalMatrixCandidates] = useState<number>(0);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [differentialEntries, setDifferentialEntries] = useState<DifferentialRemedyEntry[] | null>(null);
  const [isLoadingDifferential, setIsLoadingDifferential] = useState<boolean>(false);

  // Mobile/Tablet view switch (Desktop shows split panels simultaneously)
  const [mobileTab, setMobileTab] = useState<"browse" | "matrix" | "mm">("browse");

  // Remedy Clinical Profile Inspector Drawer
  const [inspectedProfile, setInspectedProfile] = useState<{
    remedy: RepertoryRemedy;
    clinicalSections: ClinicalSection[];
    relations: RemedyRelationshipGraph | null;
    keynoteRubrics: Array<{
      rubricId: number;
      chapterId: number;
      fullpath: string;
      grade: 3 | 2;
    }>;
  } | null>(null);
  const [inspectorSectionGroup, setInspectorSectionGroup] = useState<string>("all");
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(false);

  // Save to Patient Consultation Modal
  const [patientModalRemedy, setPatientModalRemedy] =
    useState<AnalyzedRemedyColumn | null>(null);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState<boolean>(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [potencyNote, setPotencyNote] = useState<string>("200CH • 1 dose / globules");
  const [savePatientAsRevisit, setSavePatientAsRevisit] = useState<boolean>(true);
  const [isSavingToPatient, setIsSavingToPatient] = useState<boolean>(false);
  const [patientSaveFeedback, setPatientSaveFeedback] = useState<string | null>(null);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchCacheRef = useRef<Map<string, CachedSearchEntry>>(new Map());
  const branchCacheRef = useRef<Map<string, CachedBranchEntry>>(new Map());
  const clipboardsHydratedRef = useRef<boolean>(false);

  // Hydrate persisted clipboards from sessionStorage (cleared on tab close for clinical privacy)
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        // Migrate/remove any legacy persistent localStorage copy
        try {
          window.localStorage.removeItem(CLIPBOARDS_STORAGE_KEY);
        } catch {
          // Ignore
        }
        const saved = sessionStorage.getItem(CLIPBOARDS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CaseClipboard[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setClipboards(parsed);
            setActiveClipboardId(parsed[0].id);
          }
        }
      } catch {
        // Ignore storage error
      } finally {
        clipboardsHydratedRef.current = true;
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!clipboardsHydratedRef.current) return;
    try {
      sessionStorage.setItem(CLIPBOARDS_STORAGE_KEY, JSON.stringify(clipboards));
    } catch {
      // Ignore quota error
    }
  }, [clipboards]);

  // Initial load: chapters, stats, remedies catalog & Mind root rubrics
  useEffect(() => {
    let active = true;
    async function init() {
      setIsLoadingTree(true);
      setTreeError(null);
      try {
        const res = await fetch("/api/admin/repertory?action=init");
        if (!res.ok) throw new Error(`Failed to initialize repertory (${res.status})`);
        const data = await res.json();
        if (!active) return;
        setStats(data.stats);
        setChapters(data.chapters || []);
        setAvailableKingdoms(data.kingdoms || []);
        setAllRemedies(data.remedies || []);
        setActiveChapterId(data.initialChapterId || 0);
        setBranchRubrics(data.initialRubrics || []);
        setTotalInBranch((data.initialRubrics || []).length);
      } catch (err) {
        if (active) {
          setTreeError(
            err instanceof Error ? err.message : "Could not load repertory database."
          );
        }
      } finally {
        if (active) setIsLoadingTree(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  // Load hierarchical children when browsing chapters/sub-rubrics
  const loadBranch = useCallback(
    async (opts: {
      chapterId: number;
      motherId: number;
      offset?: number;
    }) => {
      const cacheKey = `${opts.chapterId}:${opts.motherId}:${opts.offset || 0}`;
      const cached = branchCacheRef.current.get(cacheKey);
      if (cached) {
        startUiTransition(() => {
          setTreeError(null);
          setAncestors(cached.ancestors);
          setBranchRubrics(cached.items);
          setTotalInBranch(cached.total);
          setBranchOffset(cached.offset);
        });
        return;
      }

      setIsLoadingTree(true);
      setTreeError(null);
      try {
        const params = new URLSearchParams({
          action: "children",
          chapterId: String(opts.chapterId),
          motherId: String(opts.motherId),
          offset: String(opts.offset || 0),
          limit: "90",
        });
        const res = await fetch(`/api/admin/repertory?${params.toString()}`);
        if (!res.ok) throw new Error("Failed to load chapter rubrics");
        const data = await res.json();
        const entry: CachedBranchEntry = {
          ancestors: data.ancestors || [],
          items: data.items || [],
          total: data.total || 0,
          offset: data.offset || 0,
        };
        setBoundedCache(branchCacheRef.current, cacheKey, entry);
        setAncestors(entry.ancestors);
        setBranchRubrics(entry.items);
        setTotalInBranch(entry.total);
        setBranchOffset(entry.offset);
      } catch (err) {
        setTreeError(err instanceof Error ? err.message : "Failed to load rubrics");
      } finally {
        setIsLoadingTree(false);
      }
    },
    []
  );

  // Execute search when query, multi-rubric terms, or search filters change
  const effectiveSearchQueries = useMemo(() => {
    const trimmed = searchQuery.trim();
    const list = [...searchTerms];
    if (trimmed && !list.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      list.push(trimmed);
    }
    return list;
  }, [searchTerms, searchQuery]);

  const hasActiveSearch =
    effectiveSearchQueries.length > 0 ||
    filterRemedyId > 0 ||
    minGradeFilter > 1 ||
    searchMode === "philosophy";

  function addSearchTermChip(raw?: string) {
    const clean = (raw ?? searchQuery).replace(/,+$/, "").trim();
    if (!clean) return;
    setSearchTerms((prev) =>
      prev.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? prev
        : [...prev, clean]
    );
    setSearchQuery("");
  }

  function removeSearchTermChip(term: string) {
    setSearchTerms((prev) => prev.filter((t) => t !== term));
  }

  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!hasActiveSearch) {
      return;
    }

    const params = new URLSearchParams({
      action: "search",
      mode: searchMode,
      q: searchMode === "rubric" ? effectiveSearchQueries.join(" ; ") : searchQuery.trim(),
      matchMode: searchMatchMode,
    });
    if (searchMode === "rubric") {
      for (const t of effectiveSearchQueries) {
        params.append("term", t);
      }
      if (searchChapterId > 0) {
        params.set("chapterId", String(searchChapterId));
      }
      if (filterRemedyId > 0) {
        params.set("remedyId", String(filterRemedyId));
      }
      if (minGradeFilter > 1) {
        params.set("minGrade", String(minGradeFilter));
      }
    }

    const queryStr = params.toString();
    const cached = searchCacheRef.current.get(queryStr);
    if (cached) {
      let aborted = false;
      Promise.resolve().then(() => {
        if (aborted) return;
        setSearchError(null);
        setIsSearching(false);
        startUiTransition(() => {
          if (cached.mode === "philosophy") {
            setPhilHits(cached.items);
          } else if (cached.mode === "mm") {
            setMmHits(cached.items);
          } else {
            setSearchRubricResults(cached.items);
            setSearchTotal(cached.totalMatches);
          }
        });
      });
      return () => {
        aborted = true;
      };
    }

    const controller = new AbortController();
    // Set searching immediately before debounce so "(0)" / empty-state never flashes
    setIsSearching(true);
    setSearchError(null);

    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/repertory?${queryStr}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Search request failed (${res.status})`);
        }
        const data = await res.json();
        if (controller.signal.aborted) return;

        if (searchMode === "philosophy") {
          const items = (data.items || []) as PhilosophySearchHit[];
          setBoundedCache(searchCacheRef.current, queryStr, { mode: "philosophy", items });
          startUiTransition(() => setPhilHits(items));
        } else if (searchMode === "mm") {
          const items = (data.items || []) as MmSearchHit[];
          setBoundedCache(searchCacheRef.current, queryStr, { mode: "mm", items });
          startUiTransition(() => setMmHits(items));
        } else {
          const items = (data.items || []) as RepertoryRubricNode[];
          const totalMatches = Number(data.totalMatches || 0);
          setBoundedCache(searchCacheRef.current, queryStr, {
            mode: "rubric",
            items,
            totalMatches,
          });
          startUiTransition(() => {
            setSearchRubricResults(items);
            setSearchTotal(totalMatches);
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSearchError(
          err instanceof Error ? err.message : "Network error while searching Vitalis."
        );
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    }, 180);

    return () => {
      controller.abort();
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [
    hasActiveSearch,
    searchMode,
    searchQuery,
    effectiveSearchQueries,
    searchMatchMode,
    searchChapterId,
    filterRemedyId,
    minGradeFilter,
    searchRetryNonce,
  ]);

  function switchSearchMode(nextMode: "rubric" | "mm" | "philosophy") {
    if (nextMode === searchMode) return;
    setTreeError(null);
    setSearchError(null);
    startUiTransition(() => {
      setSearchMode(nextMode);
    });
    if (nextMode === "rubric") {
      setMobileTab("browse");
      if (
        !effectiveSearchQueries.length &&
        filterRemedyId === 0 &&
        minGradeFilter === 1 &&
        activeChapterId > 0 &&
        branchRubrics.length === 0
      ) {
        loadBranch({ chapterId: activeChapterId, motherId, offset: 0 });
      }
    }
  }

  // Compute active items across chosen clipboard(s)
  const activeClipboard =
    clipboards.find((c) => c.id === activeClipboardId) || clipboards[0];

  const analysisItems: ClipboardRubricItem[] = useMemo(() => {
    if (!combineAllClipboards) return activeClipboard?.items || [];
    const merged = new Map<number, ClipboardRubricItem>();
    for (const cb of clipboards) {
      for (const it of cb.items) {
        const existing = merged.get(it.rubricId);
        if (!existing) {
          merged.set(it.rubricId, it);
        } else {
          merged.set(it.rubricId, {
            ...existing,
            weight: Math.max(existing.weight, it.weight) as 1 | 2 | 3 | 4,
            eliminating: existing.eliminating || it.eliminating,
          });
        }
      }
    }
    return Array.from(merged.values());
  }, [clipboards, activeClipboard, combineAllClipboards]);

  // Re-run Vitalis Repertorization Matrix whenever clipboard items, strategy, minCovered, or taxonomy/thermal filters change
  useEffect(() => {
    if (analysisItems.length === 0) {
      return;
    }

    let cancelled = false;
    async function runMatrix() {
      setIsAnalyzing(true);
      try {
        const res = await fetch("/api/admin/repertory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: analysisItems.map((it) => ({
              rubricId: it.rubricId,
              weight: it.weight,
              eliminating: Boolean(it.eliminating),
            })),
            strategy,
            minCovered: Math.min(minCovered, analysisItems.length),
            limit: 40,
            ...(kingdomFilter !== "all" ? { kingdom: kingdomFilter } : {}),
            ...(familyFilter !== "all" ? { family: familyFilter } : {}),
            ...(periodicRowFilter !== "all" ? { periodicRow: Number(periodicRowFilter) } : {}),
            ...(thermalFilter !== "all" ? { thermal: thermalFilter } : {}),
            ...(miasmFilter !== "all" ? { miasm: miasmFilter } : {}),
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setMatrixResults(data.results || []);
          setMatrixPolarities(data.polarities || []);
          setAvailableMatrixFamilies(data.availableFamilies || []);
          setTotalMatrixCandidates(data.totalCandidates || 0);
        }
      } finally {
        if (!cancelled) setIsAnalyzing(false);
      }
    }

    runMatrix();
    return () => {
      cancelled = true;
    };
  }, [
    analysisItems,
    strategy,
    minCovered,
    kingdomFilter,
    familyFilter,
    periodicRowFilter,
    thermalFilter,
    miasmFilter,
  ]);

  const clipboardRubricIds = new Set(
    (activeClipboard?.items || []).map((i) => i.rubricId)
  );

  const addOrToggleRubric = useCallback(
    (node: RepertoryRubricNode) => {
      setClipboards((prev) =>
        prev.map((cb) => {
          if (cb.id !== activeClipboardId) return cb;
          const exists = cb.items.some((it) => it.rubricId === node.id);
          if (exists) {
            return {
              ...cb,
              items: cb.items.filter((it) => it.rubricId !== node.id),
            };
          }
          return {
            ...cb,
            items: [
              ...cb.items,
              {
                rubricId: node.id,
                fullpath: node.fullpath,
                chapterId: node.chapterId,
                weight: 1,
                eliminating: false,
                remedyCount: node.remedyCount,
              },
            ],
          };
        })
      );
    },
    [activeClipboardId]
  );

  const openSubRubrics = useCallback(
    (node: RepertoryRubricNode) => {
      setSearchQuery("");
      setSearchTerms([]);
      setActiveChapterId(node.chapterId);
      setMotherId(node.id);
      loadBranch({
        chapterId: node.chapterId,
        motherId: node.id,
        offset: 0,
      });
    },
    [loadBranch]
  );

  const jumpCrossRef = useCallback((targetChapterId: number, targetPath: string) => {
    setSearchMode("rubric");
    setSearchTerms([]);
    setSearchChapterId(0);
    setFilterRemedyId(0);
    setFilterRemedyQuery("");
    setActiveChapterId(targetChapterId);
    setMotherId(0);
    setSearchQuery(targetPath.split(",").slice(-1)[0].trim());
  }, []);

  function updateItemWeight(rubricId: number, weight: 1 | 2 | 3 | 4) {
    setClipboards((prev) =>
      prev.map((cb) => ({
        ...cb,
        items: cb.items.map((it) =>
          it.rubricId === rubricId ? { ...it, weight } : it
        ),
      }))
    );
  }

  function toggleItemEliminating(rubricId: number) {
    setClipboards((prev) =>
      prev.map((cb) => ({
        ...cb,
        items: cb.items.map((it) =>
          it.rubricId === rubricId
            ? { ...it, eliminating: !it.eliminating }
            : it
        ),
      }))
    );
  }

  function removeClipboardItem(rubricId: number) {
    setClipboards((prev) =>
      prev.map((cb) => ({
        ...cb,
        items: cb.items.filter((it) => it.rubricId !== rubricId),
      }))
    );
  }

  function addNewClipboard() {
    const nextNum = clipboards.length + 1;
    const newId = `cb-${Date.now()}`;
    setClipboards((prev) => [
      ...prev,
      { id: newId, name: `Clipboard ${nextNum}`, items: [] },
    ]);
    setActiveClipboardId(newId);
  }

  function removeClipboard(id: string) {
    if (clipboards.length <= 1) return;
    const idx = clipboards.findIndex((cb) => cb.id === id);
    const next = clipboards.filter((cb) => cb.id !== id);
    setClipboards(next);
    if (id === activeClipboardId && next.length > 0) {
      const fallback = next[Math.min(idx, next.length - 1)] || next[0];
      setActiveClipboardId(fallback.id);
    }
  }

  function clearActiveClipboard() {
    setClipboards((prev) =>
      prev.map((cb) => (cb.id === activeClipboardId ? { ...cb, items: [] } : cb))
    );
  }

  const inspectRemedy = useCallback(async (opts: { remedyId?: number; abbrev?: string }) => {
    setIsLoadingProfile(true);
    setMobileTab("mm");
    try {
      const params = new URLSearchParams({ action: "remedy" });
      if (opts.remedyId) params.set("remedyId", String(opts.remedyId));
      else if (opts.abbrev) params.set("abbrev", opts.abbrev);
      const res = await fetch(`/api/admin/repertory?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && data.remedy) {
        setInspectedProfile({
          remedy: data.remedy as RepertoryRemedy,
          clinicalSections: (data.clinicalSections || []) as ClinicalSection[],
          relations: (data.relations || null) as RemedyRelationshipGraph | null,
          keynoteRubrics: data.keynoteRubrics || [],
        });
        setInspectorSectionGroup("all");
      }
    } finally {
      setIsLoadingProfile(false);
    }
  }, [setIsLoadingProfile, setMobileTab, setInspectedProfile, setInspectorSectionGroup]);

  async function openDifferentialCompare(idsToCompare: number[]) {
    const cleanIds = idsToCompare.slice(0, 3);
    if (cleanIds.length < 2) return;
    setIsLoadingDifferential(true);
    setDifferentialEntries([]);
    try {
      const rubParam = analysisItems.map((it) => it.rubricId).join(",");
      const res = await fetch(
        `/api/admin/repertory?action=compare&ids=${cleanIds.join(",")}&rubrics=${rubParam}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) {
        setDifferentialEntries(data.items || []);
      }
    } finally {
      setIsLoadingDifferential(false);
    }
  }

  function toggleCompareRemedy(remedyId: number) {
    setCompareIds((prev) =>
      prev.includes(remedyId)
        ? prev.filter((x) => x !== remedyId)
        : prev.length >= 3
        ? [...prev.slice(1), remedyId]
        : [...prev, remedyId]
    );
  }

  async function openSaveToPatientModal(col: AnalyzedRemedyColumn) {
    setPatientModalRemedy(col);
    setPatientSaveFeedback(null);
    setPotencyNote(`${col.name} (${col.abbrev}) — 200CH`);
    if (patients.length === 0) {
      setIsLoadingPatients(true);
      try {
        const res = await fetch("/api/admin/patients");
        if (res.ok) {
          const data = await res.json();
          const list = (data.patients || []) as PatientRecord[];
          setPatients(list);
          if (list[0]) setSelectedPatientId(list[0].id);
        }
      } finally {
        setIsLoadingPatients(false);
      }
    }
  }

  async function handleSaveToPatient() {
    if (!patientModalRemedy || !selectedPatientId) return;
    const patient = patients.find((p) => p.id === selectedPatientId);
    if (!patient) return;

    setIsSavingToPatient(true);
    setPatientSaveFeedback(null);
    try {
      const topSummary = effectiveMatrixResults
        .slice(0, 5)
        .map((m) => `${m.abbrev} (${m.coveredCount}/${analysisItems.length}, Score ${m.totalScore})`)
        .join(", ");

      const header = `Repertorization (${strategy}): ${topSummary}\nSelected Rubrics:\n`;
      const maxNotesLen = 2000;
      const rubricLines = analysisItems.map(
        (r) => `• ${r.fullpath} [×${r.weight}${r.eliminating ? ", Eliminating" : ""}]`
      );
      let visitNotes = `${header}${rubricLines.join("\n")}`;
      if (visitNotes.length > maxNotesLen) {
        const lines: string[] = [];
        let len = header.length;
        for (let i = 0; i < rubricLines.length; i++) {
          const line = rubricLines[i];
          const remaining = rubricLines.length - i;
          const suffix = `\n... (+${remaining} more rubrics)`;
          const addedLen = (lines.length > 0 ? 1 : 0) + line.length;
          if (len + addedLen + suffix.length <= maxNotesLen) {
            lines.push(line);
            len += addedLen;
          } else {
            visitNotes = `${header}${lines.join("\n")}${suffix}`.slice(0, maxNotesLen);
            break;
          }
        }
        if (visitNotes.length > maxNotesLen) {
          visitNotes = visitNotes.slice(0, maxNotesLen);
        }
      }

      const res = await fetch("/api/admin/patients", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: patient.id,
          isRevisit: savePatientAsRevisit,
          visitDate: getLocalDateISO(),
          chiefComplaints: patient.chiefComplaints,
          diagnosis: patient.diagnosis,
          prescription: potencyNote.trim() || patientModalRemedy.name,
          visitNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update patient record");
      }

      setPatientSaveFeedback(
        `Saved ${patientModalRemedy.abbrev} repertorization to ${patient.fullName} (${patient.patientNo}).`
      );
      setPatients((prev) =>
        prev.map((p) => (p.id === patient.id ? (data.patient as PatientRecord) : p))
      );
    } catch (err) {
      setPatientSaveFeedback(
        err instanceof Error ? err.message : "Could not save to patient record"
      );
    } finally {
      setIsSavingToPatient(false);
    }
  }

  const effectiveMmHits = hasActiveSearch ? mmHits : [];
  const effectivePhilHits = searchMode === "philosophy" ? philHits : [];
  const effectiveSearchTotal = hasActiveSearch ? searchTotal : 0;
  const rawMatrixResults = analysisItems.length > 0 ? matrixResults : [];
  const matrixFamilies =
    availableMatrixFamilies.length > 0
      ? availableMatrixFamilies
      : Array.from(
          new Set(
            rawMatrixResults
              .filter((c) => c.family && (kingdomFilter === "all" || c.kingdom === kingdomFilter))
              .map((c) => c.family as string)
          )
        ).sort();
  const effectiveMatrixResults = rawMatrixResults.filter((c) => {
    if (kingdomFilter !== "all" && c.kingdom !== kingdomFilter) return false;
    if (familyFilter !== "all" && c.family !== familyFilter) return false;
    if (periodicRowFilter !== "all" && String(c.periodicMetadata?.series_row || "") !== periodicRowFilter) return false;
    if (thermalFilter !== "all" && c.thermal !== thermalFilter) return false;
    if (miasmFilter !== "all" && !(c.miasms || []).includes(miasmFilter)) return false;
    return true;
  });
  const effectiveTotalCandidates =
    analysisItems.length > 0 ? totalMatrixCandidates : 0;

  const matchingFilterRemedies = useMemo(() => {
    const q = deferredRemedyQuery.trim().toLowerCase();
    if (!q) return [];
    return allRemedies
      .filter(
        (r) =>
          r.abbrev.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [allRemedies, deferredRemedyQuery]);

  const activeChapter = chapters.find((c) => c.id === activeChapterId);

  return (
    <div className="min-h-screen h-screen w-full 2xl:max-w-[3200px] 2xl:mx-auto flex flex-col bg-[#FAF8F5] dark:bg-[#070908] text-[#14221B] dark:text-[#FAF8F5] overflow-hidden font-sans antialiased">
      {/* Top Studio Header */}
      <header className="shrink-0 px-3 sm:px-5 py-2 border-b border-[#E8E1D5]/90 dark:border-[rgba(210,235,225,0.12)] bg-[#FFFEFB]/90 dark:bg-[#0E1613]/92 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <Link
            href="/admin"
            prefetch={true}
            className="h-9 px-3 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 hover:border-[#C5A059] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C5A059]" />
            <span className="hidden sm:inline">Patients</span>
          </Link>

          <Link
            href="/admin/study-material"
            prefetch={true}
            className="h-9 px-3 rounded-xl border border-[#0E7C7B]/25 bg-[#0E7C7B]/8 hover:bg-[#0E7C7B]/15 text-[#0A5E5D] dark:text-[#2DD4BF] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Library</span>
          </Link>

          <div
            className="min-w-0 flex items-center gap-1.5"
            title={
              stats
                ? `${stats.chapterCount} Chapters · ${stats.rubricCount.toLocaleString()} Unified Rubrics · ${stats.remedyLinkCount.toLocaleString()} Remedy Links · ${stats.synonymRuleCount || 0} Clinical Synonyms`
                : "Vitalis · Clinical Repertory"
            }
          >
            <VitalisIcon className="w-4 h-4 shrink-0" />
            <h1 className="font-sans font-bold text-sm truncate text-[#14221B] dark:text-[#FAF8F5]">
              Vitalis
            </h1>
            {stats && (
              <span className="hidden 2xl:inline text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] truncate ml-1">
                · {stats.rubricCount.toLocaleString()} rubrics
              </span>
            )}
          </div>
        </div>

        {/* Center Command Search Bar (Vitalis Rubrics, Materia Medica & Philosophy) */}
        <div className="flex flex-wrap items-center gap-1.5 flex-1 max-w-2xl">
          <div className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => switchSearchMode("rubric")}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                searchMode === "rubric"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7]"
              }`}
            >
              Rubrics
            </button>
            <button
              type="button"
              onClick={() => switchSearchMode("mm")}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                searchMode === "mm"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7]"
              }`}
            >
              Materia Medica
            </button>
            <button
              type="button"
              onClick={() => switchSearchMode("philosophy")}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                searchMode === "philosophy"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7]"
              }`}
            >
              Philosophy
            </button>
          </div>

          <div className="relative flex-1 min-w-[220px] flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#C5A059] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  if (searchMode === "rubric" && val.endsWith(",") && val.slice(0, -1).trim()) {
                    addSearchTermChip(val.slice(0, -1));
                    return;
                  }
                  setSearchQuery(val);
                }}
                onKeyDown={(e) => {
                  if (searchMode === "rubric" && e.key === "Enter" && searchQuery.trim()) {
                    e.preventDefault();
                    addSearchTermChip();
                  }
                }}
                placeholder={
                  searchMode === "rubric"
                    ? searchTerms.length > 0
                      ? "Add another rubric term & press Enter..."
                      : "Search Vitalis rubrics (press Enter or ,)..."
                    : searchMode === "philosophy"
                    ? "Search Vitalis clinical methodology, miasms & therapeutics..."
                    : "Search Vitalis Materia Medica across all remedies & keynotes..."
                }
                className="w-full h-9 pl-8 pr-8 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
              />
              {(searchQuery || searchTerms.length > 0 || searchChapterId > 0 || filterRemedyId > 0 || minGradeFilter > 1) && (
                <button
                  type="button"
                  aria-label="Clear search and filters"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchTerms([]);
                    setSearchChapterId(0);
                    setFilterRemedyId(0);
                    setFilterRemedyQuery("");
                    setMinGradeFilter(1);
                    loadBranch({ chapterId: activeChapterId, motherId });
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#5C6B62] hover:text-[#14221B] dark:text-[#A3ACA7] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {searchMode === "rubric" && searchQuery.trim() && (
              <button
                type="button"
                onClick={() => addSearchTermChip()}
                title="Pin this rubric term so you can add more rubrics to your search"
                className="h-9 px-2.5 rounded-xl bg-[#0E7C7B]/12 hover:bg-[#0E7C7B]/22 text-[#0E7C7B] dark:text-[#2DD4BF] border border-[#0E7C7B]/35 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add Rubric</span>
              </button>
            )}
          </div>

          {searchMode === "rubric" && (
            <div className="hidden md:flex items-center gap-1.5">
              {effectiveSearchQueries.length > 1 && (
                <div
                  role="group"
                  aria-label="Multi-rubric search matching mode"
                  className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setSearchMatchMode("or")}
                    title="Show best matching rubrics across any added rubric term"
                    className={`h-8 px-2 rounded-lg text-[10px] font-semibold cursor-pointer ${
                      searchMatchMode === "or"
                        ? "bg-[#0E7C7B] text-white"
                        : "text-[#5C6B62] dark:text-[#A3ACA7]"
                    }`}
                  >
                    Any (OR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchMatchMode("and")}
                    title="Only show single rubrics containing all search terms together"
                    className={`h-8 px-2 rounded-lg text-[10px] font-semibold cursor-pointer ${
                      searchMatchMode === "and"
                        ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                        : "text-[#5C6B62] dark:text-[#A3ACA7]"
                    }`}
                  >
                    Combine (AND)
                  </button>
                </div>
              )}

              {!isChaptersOpen && (
                <select
                  value={searchChapterId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setSearchChapterId(id);
                    if (id > 0 && !hasActiveSearch) {
                      setActiveChapterId(id);
                      setMotherId(0);
                      loadBranch({ chapterId: id, motherId: 0, offset: 0 });
                    }
                  }}
                  aria-label="Filter search by chapter"
                  title="Scope search to all chapters or a specific chapter"
                  className={`h-9 px-2.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                    searchChapterId > 0
                      ? "border-[#C5A059] bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583]"
                      : "border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[#14221B] dark:text-[#FAF8F5]"
                  }`}
                >
                  <option value={0}>All Chapters</option>
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name} ({ch.rubricCount})
                    </option>
                  ))}
                </select>
              )}

              <select
                value={minGradeFilter}
                onChange={(e) =>
                  setMinGradeFilter(Number(e.target.value) as 1 | 2 | 3)
                }
                aria-label="Minimum remedy grade"
                className="h-9 px-2 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[11px] font-semibold text-[#14221B] dark:text-[#FAF8F5] cursor-pointer"
              >
                <option value={1}>Grade 1+</option>
                <option value={2}>Grade 2+</option>
                <option value={3}>Grade 3 Only</option>
              </select>
            </div>
          )}
        </div>

        {/* Tablet/Mobile Panel Tabs */}
        <div className="flex lg:hidden items-center gap-1 rounded-xl border border-[#E8E1D5] dark:border-white/15 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]">
          {(
            [
              { id: "browse", label: "Rubrics" },
              {
                id: "matrix",
                label: `Matrix (${analysisItems.length})`,
              },
              { id: "mm", label: "Materia Medica" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id)}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                mobileTab === t.id
                  ? "bg-[#C5A059] text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Pinned Multi-Rubric Search Chips Row */}
      {searchTerms.length > 0 && (
        <div className="shrink-0 px-4 py-1.5 border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5]/90 dark:bg-[#0D1310] flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#C5A059] mr-1">
            Multi-Rubric Query ({searchMatchMode === "or" ? "Any" : "All"}):
          </span>
          {searchTerms.map((term) => (
            <span
              key={term}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF] border border-[#0E7C7B]/25 text-[11px] font-semibold"
            >
              <span>{term}</span>
              <button
                type="button"
                onClick={() => removeSearchTermChip(term)}
                aria-label={`Remove search term ${term}`}
                className="hover:text-red-500 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => {
              setSearchTerms([]);
              if (!searchQuery.trim() && filterRemedyId === 0 && minGradeFilter === 1) {
                loadBranch({ chapterId: activeChapterId, motherId });
              }
            }}
            className="text-[11px] text-[#5C6B62] hover:text-red-500 ml-auto cursor-pointer"
          >
            Clear terms
          </button>
        </div>
      )}

      {/* Main Workspace: Responsive 4-Column Split (Chapters | Rubrics | Matrix | Clinical Inspector) */}
      <div
        ref={workspaceRef}
        style={
          {
            "--ch-pct": `${colPcts.chapters}%`,
            "--mx-pct": `${colPcts.matrix}%`,
            "--mm-pct": `${colPcts.mm}%`,
          } as React.CSSProperties
        }
        className="flex-1 min-h-0 flex overflow-hidden"
      >
        {/* Column 1: Unified Vitalis Chapters Rail */}
        {isChaptersOpen && (
          <>
            <ChaptersPanel
              chapters={chapters}
              activeChapterId={activeChapterId}
              searchChapterId={searchChapterId}
              isSearchScoping={hasActiveSearch && searchMode === "rubric"}
              leftFontLevel={leftFontLevel}
              mobileVisible={mobileTab === "browse"}
              filterRemedyQuery={filterRemedyQuery}
              filterRemedyId={filterRemedyId}
              matchingFilterRemedies={matchingFilterRemedies}
              selectedFilterRemedyAbbrev={
                allRemedies.find((r) => r.id === filterRemedyId)?.abbrev
              }
              onHidePanel={() => setIsChaptersOpen(false)}
              onSelectAllChapters={() => setSearchChapterId(0)}
              onSelectChapter={(chapterId) => {
                startUiTransition(() => {
                  if (hasActiveSearch && searchMode === "rubric") {
                    setSearchChapterId(chapterId === searchChapterId ? 0 : chapterId);
                    return;
                  }
                  setSearchMode("rubric");
                  setSearchQuery("");
                  setSearchTerms([]);
                  setSearchChapterId(0);
                  setFilterRemedyId(0);
                  setFilterRemedyQuery("");
                  setActiveChapterId(chapterId);
                  setMotherId(0);
                });
                if (!(hasActiveSearch && searchMode === "rubric")) {
                  loadBranch({ chapterId, motherId: 0, offset: 0 });
                }
              }}
              onFilterRemedyQueryChange={setFilterRemedyQuery}
              onSelectFilterRemedy={(rem) => {
                setFilterRemedyId(rem.id);
                setFilterRemedyQuery(rem.abbrev);
              }}
              onClearFilterRemedy={() => {
                setFilterRemedyId(0);
                setFilterRemedyQuery("");
                loadBranch({ chapterId: activeChapterId, motherId });
              }}
            />

        {/* Drag Divider: Chapters <-> Rubrics */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize Chapters & Rubrics"
          onPointerDown={startColumnResize("chapters")}
          className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center hover:bg-[#C5A059]/35 active:bg-[#C5A059]/60 transition-colors"
        >
          <span className="w-0.5 h-8 rounded-full bg-[#D8D0C2] dark:bg-white/15" />
        </div>
          </>
        )}

        {/* Column 2: Rubrics Tree & Unified Search */}
        <section
          className={`${
            mobileTab === "browse" ? "flex" : "hidden"
          } lg:flex flex-1 min-w-0 lg:min-w-[240px] flex-col border-r border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#0B100D] overflow-hidden`}
        >
          {/* Breadcrumb & Branch Navigation Bar */}
          <div className="shrink-0 px-3.5 py-2 border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5]/70 dark:bg-[#0E1411] flex flex-wrap items-center justify-between gap-2">
            {!isChaptersOpen && (
              <button
                type="button"
                onClick={() => setIsChaptersOpen(true)}
                className="hidden lg:inline-flex h-7 px-2 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[11px] font-semibold text-[#C5A059] hover:border-[#C5A059] cursor-pointer items-center"
              >
                + Chapters
              </button>
            )}
            {hasActiveSearch ? (
              <div className="flex items-center gap-2 text-xs">
                <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
                <span className="font-semibold">
                  {isSearching ? (
                    searchMode === "philosophy"
                      ? "Searching Philosophy & Clinical Index..."
                      : searchMode === "mm"
                      ? "Searching Materia Medica..."
                      : "Searching Vitalis Rubrics..."
                  ) : searchMode === "philosophy" ? (
                    `Clinical Index & Methodology (${effectivePhilHits.length})`
                  ) : searchMode === "mm" ? (
                    `Materia Medica Matches (${effectiveMmHits.length})`
                  ) : (
                    `Vitalis Rubric Matches (${effectiveSearchTotal.toLocaleString()})`
                  )}
                </span>
                {searchMode === "rubric" && searchChapterId > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchChapterId(0)}
                    title="Click to search across all chapters"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF] border border-[#0E7C7B]/30 text-[11px] font-semibold hover:bg-[#0E7C7B]/20 cursor-pointer"
                  >
                    <span>
                      {chapters.find((c) => c.id === searchChapterId)?.name || "Chapter"}
                    </span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {hasActiveSearch && isSearching && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMotherId(0);
                    loadBranch({ chapterId: activeChapterId, motherId: 0, offset: 0 });
                  }}
                  className="font-bold text-[#0E7C7B] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  {activeChapter?.name || "Repertory"}
                </button>
                {ancestors.map((anc) => (
                  <span key={anc.id} className="inline-flex items-center gap-1">
                    <ChevronRight className="w-3 h-3 opacity-50" />
                    <button
                      type="button"
                      onClick={() => {
                        setMotherId(anc.id);
                        loadBranch({ chapterId: activeChapterId, motherId: anc.id, offset: 0 });
                      }}
                      className="font-medium hover:underline cursor-pointer"
                    >
                      {anc.path}
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 ml-auto">
              {/* Left-Side Data Text Size & Width Controls */}
              <div
                role="group"
                aria-label="Left panel text size"
                className="inline-flex items-center rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setLeftFontLevel((lvl) => (lvl > 0 ? ((lvl - 1) as 0 | 1 | 2 | 3) : 0))
                  }
                  disabled={leftFontLevel === 0}
                  title="Decrease left side text size"
                  className="h-6 px-1.5 rounded font-bold text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  A-
                </button>
                <span className="px-1.5 font-semibold tabular-nums text-[10px] text-[#5C6B62] dark:text-[#A3ACA7]">
                  {["100%", "115%", "130%", "145%"][leftFontLevel]}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLeftFontLevel((lvl) => (lvl < 3 ? ((lvl + 1) as 0 | 1 | 2 | 3) : 3))
                  }
                  disabled={leftFontLevel === 3}
                  title="Increase left side text size"
                  className="h-6 px-1.5 rounded font-bold text-[#0E7C7B] dark:text-[#2DD4BF] hover:bg-[#0E7C7B]/10 disabled:opacity-35 cursor-pointer"
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                onClick={toggleWidenLeft}
                title={isLeftExpanded ? "Restore balanced columns" : "Widen left rubric view"}
                className={`hidden lg:inline-flex h-7 px-2 rounded-lg text-[11px] font-medium cursor-pointer items-center transition-colors ${
                  isLeftExpanded
                    ? "bg-[#0E7C7B]/12 text-[#0A5E5D] dark:text-[#2DD4BF] border border-[#0E7C7B]/30"
                    : "border border-transparent hover:border-[#E8E1D5] dark:hover:border-white/15 bg-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.05] text-[#5C6B62] dark:text-[#A3ACA7]"
                }`}
              >
                {isLeftExpanded ? "Split View" : "Widen"}
              </button>

              {!hasActiveSearch && totalInBranch > 90 && (
                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    disabled={branchOffset === 0}
                    onClick={() =>
                      loadBranch({
                        chapterId: activeChapterId,
                        motherId,
                        offset: Math.max(0, branchOffset - 90),
                      })
                    }
                    className="h-7 px-2 rounded-lg border border-[#E8E1D5] dark:border-white/15 disabled:opacity-35 cursor-pointer inline-flex items-center"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1 text-[#5C6B62] dark:text-[#A3ACA7]">
                    {branchOffset + 1}–{Math.min(branchOffset + 90, totalInBranch)} / {totalInBranch}
                  </span>
                  <button
                    type="button"
                    disabled={branchOffset + 90 >= totalInBranch}
                    onClick={() =>
                      loadBranch({
                        chapterId: activeChapterId,
                        motherId,
                        offset: branchOffset + 90,
                      })
                    }
                    className="h-7 px-2 rounded-lg border border-[#E8E1D5] dark:border-white/15 disabled:opacity-35 cursor-pointer inline-flex items-center"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Slim Progress Indicator + Non-Destructive Error Retry Banner */}
          {(isSearching || isPendingUi) && (
            <div className="h-0.5 w-full bg-[#C5A059]/20 overflow-hidden shrink-0">
              <div className="h-full w-1/3 bg-[#C5A059] animate-pulse rounded-full" />
            </div>
          )}

          {searchError && (
            <div className="shrink-0 px-3.5 py-2 border-b border-red-200 dark:border-red-900/50 bg-red-50/90 dark:bg-red-950/35 flex items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
              <span className="truncate">{searchError}</span>
              <button
                type="button"
                onClick={() => {
                  searchCacheRef.current.clear();
                  setSearchRetryNonce((n) => n + 1);
                }}
                className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* List Body */}
          <div
            className={`flex-1 overflow-y-auto divide-y divide-[#E8E1D5]/70 dark:divide-white/5 transition-opacity duration-150 ${
              isSearching || isPendingUi ? "opacity-60" : "opacity-100"
            }`}
          >
            {isLoadingTree ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#5C6B62]">
                <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
                <span>Loading repertory rubrics...</span>
              </div>
            ) : treeError ? (
              <div className="p-6 text-sm text-red-600 dark:text-red-400">
                {treeError}
              </div>
            ) : searchMode === "philosophy" ? (
              effectivePhilHits.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  {isSearching
                    ? "Searching Vitalis philosophy & clinical methodology..."
                    : "Type clinical keywords (e.g. \"vital force\", \"second prescription\", \"sycosis\") to search Vitalis philosophy & therapeutics."}
                </div>
              ) : (
                effectivePhilHits.map((hit, idx) => {
                  const isExp = expandedPhilId === hit.id;
                  return (
                    <div
                      key={`${hit.id}-${idx}`}
                      className="p-3.5 hover:bg-[#FAF8F5] dark:hover:bg-white/[0.02] transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#C5A059]/15 text-[#82611F] dark:text-[#E5C583] shrink-0">
                            {hit.category}
                          </span>
                          <span className="font-bold text-xs text-[#0E7C7B] dark:text-[#2DD4BF] truncate">
                            {hit.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedPhilId(isExp ? null : hit.id)}
                          className="px-2 py-0.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 text-[10px] font-semibold hover:border-[#C5A059] cursor-pointer shrink-0"
                        >
                          {isExp ? "Collapse" : "Read Full"}
                        </button>
                      </div>
                      <p className="text-xs text-[#3D4B43] dark:text-[#C8D1CC] leading-relaxed max-w-[75ch] whitespace-pre-line">
                        {isExp ? hit.content : hit.snippet}
                      </p>
                    </div>
                  );
                })
              )
            ) : searchMode === "mm" ? (
              !hasActiveSearch ? (
                <div className="p-8 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  Type a remedy name or clinical symptom above to search Vitalis Materia Medica.
                </div>
              ) : isSearching && effectiveMmHits.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C5A059]" />
                  <span>Searching Vitalis Materia Medica...</span>
                </div>
              ) : effectiveMmHits.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  No Materia Medica passages matched &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                effectiveMmHits.map((hit, i) => (
                  <div
                    key={`${hit.remedyId}-${i}`}
                    className="p-3.5 hover:bg-[#FAF8F5] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          inspectRemedy({
                            remedyId: hit.remedyId,
                            abbrev: hit.abbrev,
                          })
                        }
                        className="text-left group cursor-pointer flex flex-wrap items-center gap-1.5"
                      >
                        <span className="font-bold text-sm text-[#0E7C7B] dark:text-[#2DD4BF] group-hover:underline">
                          {hit.remedyName} ({hit.abbrev})
                        </span>
                        <span className="text-[11px] font-semibold text-[#C5A059]">
                          [{hit.sectionHeading || "Clinical Overview"}]
                        </span>
                        {hit.kingdom && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[#5C6B62] dark:text-[#A3ACA7]">
                            {hit.kingdom}
                            {hit.family ? ` · ${hit.family}` : ""}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          inspectRemedy({
                            remedyId: hit.remedyId,
                            abbrev: hit.abbrev,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#C5A059]/40 text-[11px] font-semibold hover:bg-[#C5A059]/15 cursor-pointer shrink-0"
                      >
                        Read Profile
                      </button>
                    </div>
                    <p
                      className={`text-[#3D4B43] dark:text-[#C8D1CC] mt-1.5 leading-relaxed max-w-[75ch] ${
                        leftFontLevel === 0
                          ? "text-xs"
                          : leftFontLevel === 1
                          ? "text-sm"
                          : leftFontLevel === 2
                          ? "text-[15px]"
                          : "text-base"
                      }`}
                    >
                      {renderHighlightedClinicalText(hit.snippet)}
                    </p>
                  </div>
                ))
              )
            ) : (hasActiveSearch ? searchRubricResults : branchRubrics).length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                {hasActiveSearch ? (
                  isSearching ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#C5A059]" />
                      <span>Searching Vitalis rubrics...</span>
                    </span>
                  ) : (
                    <>
                      No matching rubrics found. Try broader words (e.g.{" "}
                      <code>pain stomach burning</code>).
                    </>
                  )
                ) : (
                  "Select a chapter from the left panel to browse Vitalis rubrics."
                )}
              </div>
            ) : (
              (hasActiveSearch ? searchRubricResults : branchRubrics).map((node) => (
                <RubricCard
                  key={node.id}
                  node={node}
                  inClipboard={clipboardRubricIds.has(node.id)}
                  hasActiveSearch={hasActiveSearch}
                  leftFontLevel={leftFontLevel}
                  onOpenSubRubrics={openSubRubrics}
                  onJumpCrossRef={jumpCrossRef}
                  onInspectRemedy={inspectRemedy}
                  onToggleClipboard={addOrToggleRubric}
                />
              ))
            )}
          </div>
        </section>

        {/* Drag Divider: Rubrics <-> Matrix */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize Rubrics & Matrix"
          onPointerDown={startColumnResize("matrix")}
          className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center hover:bg-[#C5A059]/35 active:bg-[#C5A059]/60 transition-colors"
        >
          <span className="w-0.5 h-8 rounded-full bg-[#D8D0C2] dark:bg-white/15" />
        </div>

        {/* Column 3: Multi-Clipboard + Vitalis Repertorization Matrix */}
        <section
          className={`${
            mobileTab === "matrix" ? "flex" : "hidden"
          } lg:flex w-full lg:w-[var(--mx-pct)] lg:min-w-[260px] shrink-0 border-r border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex-col overflow-hidden`}
        >
          {/* Clipboard Tabs & Strategy Controls */}
          <div className="shrink-0 p-3 border-b border-[#E8E1D5] dark:border-white/10 space-y-2.5 bg-white/80 dark:bg-[#0D1310]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {clipboards.map((cb) => {
                  const active = cb.id === activeClipboardId;
                  const shortName = cb.name.split("•")[0].trim();
                  return (
                    <div
                      key={cb.id}
                      className={`inline-flex items-center h-7 rounded-lg text-[11px] font-semibold whitespace-nowrap border shrink-0 ${
                        active
                          ? "border-[#C5A059] bg-[#C5A059] text-[#08170F]"
                          : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveClipboardId(cb.id)}
                        className={`h-full cursor-pointer ${
                          clipboards.length > 1 ? "pl-2.5 pr-1.5" : "px-2.5"
                        }`}
                      >
                        {shortName} ({cb.items.length})
                      </button>
                      {clipboards.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeClipboard(cb.id)}
                          aria-label={`Remove ${shortName}`}
                          title={`Remove ${shortName}`}
                          className={`h-full pr-1.5 pl-0.5 flex items-center cursor-pointer transition-colors ${
                            active
                              ? "text-[#08170F]/70 hover:text-[#08170F]"
                              : "text-[#5C6B62]/70 hover:text-red-500 dark:text-[#A3ACA7]/70 dark:hover:text-red-400"
                          }`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={addNewClipboard}
                  title="Add another case clipboard"
                  className="h-7 w-7 rounded-lg border border-dashed border-[#C5A059]/60 flex items-center justify-center text-[#C5A059] hover:bg-[#C5A059]/15 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeClipboard && activeClipboard.items.length > 0 && (
                <button
                  type="button"
                  onClick={clearActiveClipboard}
                  title="Clear active clipboard"
                  className="text-[11px] text-red-500 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={strategy}
                onChange={(e) =>
                  setStrategy(e.target.value as RepertoryAnalysisStrategy)
                }
                aria-label="Repertorization Analysis Method"
                className="h-8 px-2.5 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[11px] font-semibold cursor-pointer"
              >
                <option value="totality">Analysis: Totality (Rubrics Covered)</option>
                <option value="intensity">Analysis: Intensity (Sum of Degrees)</option>
                <option value="smallRemedies">Analysis: Small Remedies (Rare Boost)</option>
                <option value="prominence">Analysis: Grade-3 Keynote Prominence</option>
              </select>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCombineAllClipboards((v) => !v)}
                  className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    combineAllClipboards
                      ? "border-[#0E7C7B] bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF]"
                      : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{combineAllClipboards ? "All Clipboards" : "Active Only"}</span>
                </button>
                {analysisItems.length > 1 && (
                  <select
                    value={minCovered}
                    onChange={(e) => setMinCovered(Number(e.target.value))}
                    aria-label="Minimum rubrics covered"
                    className="h-8 px-2 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[11px] font-semibold cursor-pointer"
                  >
                    <option value={1}>Min: 1+</option>
                    {analysisItems.length >= 2 && (
                      <option value={Math.min(2, analysisItems.length)}>Min: 2+</option>
                    )}
                    {analysisItems.length >= 3 && (
                      <option value={Math.min(3, analysisItems.length)}>Min: 3+</option>
                    )}
                    <option value={analysisItems.length}>
                      All ({analysisItems.length})
                    </option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Matrix Content */}
          <div className="flex-1 overflow-auto p-3 space-y-3">
            {analysisItems.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#5C6B62] dark:text-[#A3ACA7]">
                <Grid3x3 className="w-10 h-10 text-[#C5A059]/60 mb-2.5" />
                <p className="text-sm font-semibold text-[#14221B] dark:text-[#FAF8F5]">
                  Your Case Clipboard Is Empty
                </p>
                <p className="text-xs mt-1 max-w-xs leading-relaxed">
                  Click <strong>+ Take</strong> on any symptom rubric from Chapters or Search to build your live Vitalis repertorization grid.
                </p>
              </div>
            ) : (
              <>
                {/* Selected Rubrics List with Weights & Eliminating Toggle */}
                <div className="rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#0E1411] divide-y divide-[#E8E1D5]/60 dark:divide-white/5">
                  {analysisItems.map((it, idx) => (
                    <div
                      key={it.rubricId}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-bold text-[#C5A059] mr-1.5">
                          {idx + 1}.
                        </span>
                        <span className="font-medium text-[#14221B] dark:text-[#FAF8F5]">
                          {it.fullpath}
                        </span>
                        <span className="ml-1.5 text-[10px] text-[#5C6B62] dark:text-[#808A85]">
                          ({it.remedyCount})
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {/* Weight Cycle */}
                        <button
                          type="button"
                          onClick={() =>
                            updateItemWeight(
                              it.rubricId,
                              ((it.weight % 4) + 1) as 1 | 2 | 3 | 4
                            )
                          }
                          title="Symptom importance multiplier (click to cycle ×1 to ×4)"
                          className="h-6 px-1.5 rounded-md border border-[#E8E1D5] dark:border-white/15 text-[10px] font-bold hover:border-[#C5A059] cursor-pointer"
                        >
                          ×{it.weight}
                        </button>

                        {/* Eliminating Symptom Toggle */}
                        <button
                          type="button"
                          onClick={() => toggleItemEliminating(it.rubricId)}
                          title="Eliminating Symptom: exclude any remedy not present in this rubric"
                          className={`h-6 px-1.5 rounded-md text-[10px] font-bold cursor-pointer inline-flex items-center gap-0.5 ${
                            it.eliminating
                              ? "bg-red-600 text-white"
                              : "border border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
                          }`}
                        >
                          <ShieldAlert className="w-2.5 h-2.5" />
                          <span>Elim</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => removeClipboardItem(it.rubricId)}
                          aria-label="Remove rubric"
                          className="p-1 text-[#5C6B62] hover:text-red-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Top Ranked Remedies — Stacked View (default) or Matrix View */}
                <div className="rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#0E1411] overflow-hidden">
                  <div className="px-3 py-2 border-b border-[#E8E1D5] dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-[#C5A059]">
                      Top Ranked Remedies ({effectiveTotalCandidates} Matching)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isAnalyzing && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                      )}
                      {availableKingdoms.length > 0 && (
                        <select
                          value={kingdomFilter}
                          onChange={(e) => {
                            setKingdomFilter(e.target.value as RemedyKingdom | "all");
                            setFamilyFilter("all");
                          }}
                          aria-label="Filter ranked remedies by Kingdom"
                          className="h-6 px-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-[10px] font-semibold cursor-pointer"
                        >
                          <option value="all">All Kingdoms</option>
                          {availableKingdoms.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      )}
                      {matrixFamilies.length > 0 && (
                        <select
                          value={familyFilter}
                          onChange={(e) => setFamilyFilter(e.target.value)}
                          aria-label="Filter ranked remedies by Family"
                          className="h-6 px-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-[10px] font-semibold max-w-[130px] cursor-pointer"
                        >
                          <option value="all">All Families</option>
                          {matrixFamilies.map((fam) => (
                            <option key={fam} value={fam}>
                              {fam}
                            </option>
                          ))}
                        </select>
                      )}
                      <select
                        value={periodicRowFilter}
                        onChange={(e) => setPeriodicRowFilter(e.target.value)}
                        aria-label="Filter ranked remedies by Periodic Table Series Row"
                        className="h-6 px-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-[10px] font-semibold cursor-pointer"
                      >
                        <option value="all">All Periodic Rows</option>
                        <option value="2">Row 2 (C/N/F/Li)</option>
                        <option value="3">Row 3 (Na/Mg/P/S/Si)</option>
                        <option value="4">Row 4 (K/Ca/Ferr/Cu/Zn/As)</option>
                        <option value="5">Row 5 (Ag/Sn/Sb/I)</option>
                        <option value="6">Row 6 (Ba/Au/Hg/Pb/Pt)</option>
                      </select>
                      <select
                        value={thermalFilter}
                        onChange={(e) => setThermalFilter(e.target.value as RemedyThermal | "all")}
                        aria-label="Filter ranked remedies by Thermal modality"
                        className="h-6 px-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-[10px] font-semibold cursor-pointer"
                      >
                        <option value="all">All Thermals</option>
                        <option value="Chilly">Chilly</option>
                        <option value="Hot">Hot</option>
                        <option value="Ambithermal">Ambithermal</option>
                      </select>
                      <select
                        value={miasmFilter}
                        onChange={(e) => setMiasmFilter(e.target.value as RemedyMiasm | "all")}
                        aria-label="Filter ranked remedies by Miasm"
                        className="h-6 px-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-[10px] font-semibold cursor-pointer"
                      >
                        <option value="all">All Miasms</option>
                        <option value="Psora">Psora</option>
                        <option value="Sycosis">Sycosis</option>
                        <option value="Syphilis">Syphilis</option>
                        <option value="Tubercular">Tubercular</option>
                      </select>
                      {effectiveMatrixResults.length >= 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            openDifferentialCompare(
                              compareIds.length >= 2
                                ? compareIds
                                : effectiveMatrixResults.slice(0, 3).map((c) => c.remedyId)
                            )
                          }
                          title="Compare 2–3 candidate remedies side by side"
                          className="h-6 px-2 rounded-lg border border-[#0E7C7B]/40 bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF] text-[10px] font-bold hover:bg-[#0E7C7B]/20 cursor-pointer"
                        >
                          {compareIds.length >= 2 ? `Compare (${compareIds.length})` : "Compare Top 3"}
                        </button>
                      )}
                      <div
                        role="group"
                        aria-label="Remedy view layout"
                        className="inline-flex rounded-lg border border-[#E8E1D5] dark:border-white/15 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]"
                      >
                        <button
                          type="button"
                          onClick={() => setRemedyViewMode("stack")}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                            remedyViewMode === "stack"
                              ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                              : "text-[#5C6B62] dark:text-[#A3ACA7]"
                          }`}
                        >
                          Stack
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemedyViewMode("matrix")}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                            remedyViewMode === "matrix"
                              ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                              : "text-[#5C6B62] dark:text-[#A3ACA7]"
                          }`}
                        >
                          Matrix
                        </button>
                      </div>
                    </div>
                  </div>

                  {effectiveMatrixResults.length === 0 ? (
                    <div className="p-5 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                      No single remedy satisfies all active <strong>Eliminating</strong> / minimum coverage filters together. Try relaxing one filter.
                    </div>
                  ) : remedyViewMode === "stack" ? (
                    <div className="divide-y divide-[#E8E1D5]/70 dark:divide-white/5">
                      {effectiveMatrixResults.map((col, idx) => (
                        <div
                          key={col.remedyId}
                          className="p-3 hover:bg-[#FAF8F5]/80 dark:hover:bg-white/[0.02] transition-colors space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] font-bold text-[#C5A059] tabular-nums">
                                  #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    inspectRemedy({
                                      remedyId: col.remedyId,
                                      abbrev: col.abbrev,
                                    })
                                  }
                                  className="text-xs font-bold text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] dark:hover:text-[#2DD4BF] cursor-pointer text-left"
                                >
                                  {col.name} ({col.abbrev})
                                </button>
                                {col.kingdom && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#C5A059]/12 text-[#82611F] dark:text-[#E5C583] font-semibold">
                                    {col.kingdom}
                                    {col.family ? ` · ${col.family}` : ""}
                                    {col.periodicMetadata?.series_row
                                      ? ` · P-Row ${col.periodicMetadata.series_row}${col.periodicMetadata.group_column ? ` Col ${col.periodicMetadata.group_column}` : ""}`
                                      : ""}
                                  </span>
                                )}
                                {col.thermal && (
                                  <span
                                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${
                                      col.thermal === "Hot"
                                        ? "bg-orange-500/15 text-orange-700 dark:text-orange-300"
                                        : col.thermal === "Chilly"
                                        ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                        : "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                                    }`}
                                  >
                                    {col.thermal}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] mt-0.5">
                                Covers{" "}
                                <strong className="text-[#14221B] dark:text-[#FAF8F5]">
                                  {col.coveredCount}/{analysisItems.length}
                                </strong>{" "}
                                • Score{" "}
                                <strong className="text-[#14221B] dark:text-[#FAF8F5]">
                                  {col.totalScore}
                                </strong>{" "}
                                • Grades:{" "}
                                <span className="text-rose-600 dark:text-rose-400 font-bold">
                                  {col.grade3Count}×3
                                </span>{" "}
                                /{" "}
                                <span className="text-[#0E7C7B] dark:text-[#2DD4BF] font-semibold">
                                  {col.grade2Count}×2
                                </span>{" "}
                                / {col.grade1Count}×1
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleCompareRemedy(col.remedyId)}
                                title="Select up to 3 remedies for Side-by-Side Differential"
                                className={`h-7 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                                  compareIds.includes(col.remedyId)
                                    ? "border-[#0E7C7B] bg-[#0E7C7B] text-white"
                                    : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#0E7C7B]"
                                }`}
                              >
                                {compareIds.includes(col.remedyId) ? "✓ Diff" : "+ Diff"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  inspectRemedy({
                                    remedyId: col.remedyId,
                                    abbrev: col.abbrev,
                                  })
                                }
                                className="h-7 px-2 rounded-lg border border-[#E8E1D5] dark:border-white/15 text-[10px] font-semibold hover:border-[#C5A059] cursor-pointer"
                              >
                                MM
                              </button>
                              <button
                                type="button"
                                onClick={() => openSaveToPatientModal(col)}
                                className="h-7 px-2.5 rounded-lg bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>Prescribe</span>
                              </button>
                            </div>
                          </div>

                          {/* Matched Rubric Grades Stacked Cleanly as Chips */}
                          <div className="flex flex-wrap gap-1">
                            {analysisItems.map((it, rIdx) => {
                              const grade = col.gradesByRubric[it.rubricId];
                              if (!grade) return null;
                              const parts = it.fullpath
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean);
                              const shortLabel =
                                parts.length <= 3
                                  ? it.fullpath
                                  : `${parts[0]}, … ${parts.slice(-2).join(", ")}`;
                              return (
                                <span
                                  key={it.rubricId}
                                  title={it.fullpath}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] bg-[#FAF8F5] dark:bg-white/[0.04] border border-[#E8E1D5] dark:border-white/10 text-[#4D5C53] dark:text-[#B8C2BC]"
                                >
                                  <span className="truncate max-w-[195px]">
                                    {rIdx + 1}. {shortLabel}
                                  </span>
                                  <span
                                    className={`inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-bold ${
                                      grade === 3
                                        ? "bg-rose-600 text-white"
                                        : grade === 2
                                        ? "bg-[#0E7C7B] text-white"
                                        : "bg-[#E8E1D5] dark:bg-white/15 text-[#14221B] dark:text-[#FAF8F5]"
                                    }`}
                                  >
                                    {grade}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[11px]">
                        <thead>
                          <tr className="border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#111814]">
                            <th className="sticky left-0 z-10 bg-[#FAF8F5] dark:bg-[#111814] px-2.5 py-2 text-left font-semibold min-w-[125px] border-r border-[#E8E1D5]/80 dark:border-white/10">
                              Rubric / Score
                            </th>
                            {effectiveMatrixResults.slice(0, 18).map((col) => (
                              <th
                                key={col.remedyId}
                                className="px-1.5 py-2 text-center font-bold min-w-[54px] border-r border-[#E8E1D5]/50 dark:border-white/5"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    inspectRemedy({
                                      remedyId: col.remedyId,
                                      abbrev: col.abbrev,
                                    })
                                  }
                                  title={`${col.name} — Click to view Vitalis Clinical Profile`}
                                  className="text-[#0E7C7B] dark:text-[#2DD4BF] hover:underline cursor-pointer block mx-auto"
                                >
                                  {col.abbrev}
                                </button>
                                <div className="text-[9px] font-semibold text-[#5C6B62] dark:text-[#A3ACA7] mt-0.5">
                                  {col.coveredCount}/{analysisItems.length} • {col.totalScore}
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8E1D5]/60 dark:divide-white/5">
                          {analysisItems.map((it, rIdx) => (
                            <tr key={it.rubricId}>
                              <td
                                title={it.fullpath}
                                className="sticky left-0 z-10 bg-white dark:bg-[#0E1411] px-2.5 py-1.5 font-medium truncate max-w-[140px] border-r border-[#E8E1D5]/80 dark:border-white/10"
                              >
                                {rIdx + 1}. {it.fullpath.split(",").slice(-2).join(", ").trim()}
                              </td>
                              {effectiveMatrixResults.slice(0, 18).map((col) => {
                                const grade = col.gradesByRubric[it.rubricId];
                                return (
                                  <td
                                    key={col.remedyId}
                                    className="p-1 text-center border-r border-[#E8E1D5]/40 dark:border-white/5"
                                  >
                                    {grade ? (
                                      <span
                                        className={`inline-flex items-center justify-center w-6 h-5 rounded text-[10px] ${
                                          grade === 3
                                            ? "bg-rose-600 text-white font-extrabold"
                                            : grade === 2
                                            ? "bg-[#0E7C7B] text-white font-bold"
                                            : "bg-[#E8E1D5]/70 dark:bg-white/10 text-[#14221B] dark:text-[#FAF8F5] font-medium"
                                        }`}
                                      >
                                        {grade}
                                      </span>
                                    ) : (
                                      <span className="text-[#5C6B62]/30">·</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Differential Candidates (shown when Matrix grid is active) */}
                {remedyViewMode === "matrix" && effectiveMatrixResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] px-1">
                      Differential Candidates (Confirm in MM & Save to Patient)
                    </div>
                    {effectiveMatrixResults.slice(0, 8).map((col, idx) => (
                      <div
                        key={col.remedyId}
                        className="rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#0E1411] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-[#C5A059]">
                              #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                inspectRemedy({
                                  remedyId: col.remedyId,
                                  abbrev: col.abbrev,
                                })
                              }
                              className="text-xs font-bold text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] cursor-pointer truncate"
                            >
                              {col.name} ({col.abbrev})
                            </button>
                          </div>
                          <div className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] mt-0.5">
                            Covers {col.coveredCount}/{analysisItems.length} • Score{" "}
                            <strong>{col.totalScore}</strong> • Grades:{" "}
                            <span className="text-rose-600 dark:text-rose-400 font-bold">
                              {col.grade3Count}×3
                            </span>{" "}
                            /{" "}
                            <span className="text-[#0E7C7B] dark:text-[#2DD4BF] font-semibold">
                              {col.grade2Count}×2
                            </span>{" "}
                            / {col.grade1Count}×1
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              inspectRemedy({
                                remedyId: col.remedyId,
                                abbrev: col.abbrev,
                              })
                            }
                            className="h-7 px-2 rounded-lg border border-[#E8E1D5] dark:border-white/15 text-[10px] font-semibold hover:border-[#C5A059] cursor-pointer"
                          >
                            MM
                          </button>
                          <button
                            type="button"
                            onClick={() => openSaveToPatientModal(col)}
                            className="h-7 px-2.5 rounded-lg bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Prescribe</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Polarity Analysis Opposite Modality Checks */}
                {matrixPolarities.length > 0 && (
                  <div className="rounded-2xl border border-sky-500/25 bg-sky-500/[0.06] p-3 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      Polarity Checks (Opposite Modalities to Verify)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {matrixPolarities.slice(0, 6).map((pol) => (
                        <button
                          key={pol.oppositeRubricId}
                          type="button"
                          onClick={() => {
                            setSearchMode("rubric");
                            setSearchQuery(pol.oppositePath.split(",").slice(-2).join(" ").trim());
                            setMobileTab("browse");
                          }}
                          title={`Contrast against: ${pol.sourcePath}`}
                          className="px-2 py-1 rounded-lg bg-white/80 dark:bg-black/30 border border-sky-500/30 text-[10px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-500/15 cursor-pointer"
                        >
                          ↔ {pol.oppositePath} ({pol.remedyCount})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Drag Divider: Matrix <-> Materia Medica (Drag left to enlarge MM column) */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize Materia Medica column"
          onPointerDown={startColumnResize("mm")}
          className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center hover:bg-[#C5A059]/45 active:bg-[#C5A059]/70 transition-colors"
        >
          <span className="w-0.5 h-8 rounded-full bg-[#D8D0C2] dark:bg-white/15" />
        </div>

        {/* Column 4: Vitalis Clinical Profile & Keynote Confirmation Inspector */}
        <aside
          className={`${
            mobileTab === "mm" ? "flex" : "hidden"
          } lg:flex w-full lg:w-[var(--mm-pct)] lg:min-w-[260px] shrink-0 bg-white dark:bg-[#0B100D] flex-col overflow-hidden`}
        >
          <div className="px-3.5 py-2 border-b border-[#E8E1D5] dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]/70 dark:bg-[#0E1411]">
            <div className="flex items-center gap-1.5 min-w-0">
              <FlaskConical className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059] truncate">
                Clinical Profile Inspector
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                role="group"
                aria-label="Materia Medica text size"
                className="inline-flex items-center rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] p-0.5 text-[10px]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setMmFontLevel((lvl) => (lvl > 0 ? ((lvl - 1) as 0 | 1 | 2 | 3) : 0))
                  }
                  disabled={mmFontLevel === 0}
                  title="Decrease Materia Medica text size"
                  className="h-5 px-1.5 rounded font-bold text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  A-
                </button>
                <span className="px-1 font-semibold tabular-nums text-[#5C6B62] dark:text-[#A3ACA7]">
                  {["100%", "115%", "130%", "145%"][mmFontLevel]}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMmFontLevel((lvl) => (lvl < 3 ? ((lvl + 1) as 0 | 1 | 2 | 3) : 3))
                  }
                  disabled={mmFontLevel === 3}
                  title="Increase Materia Medica text size"
                  className="h-5 px-1.5 rounded font-bold text-[#0E7C7B] dark:text-[#2DD4BF] hover:bg-[#0E7C7B]/10 disabled:opacity-35 cursor-pointer"
                >
                  A+
                </button>
              </div>
              <button
                type="button"
                onClick={toggleWidenMm}
                title={isMmExpanded ? "Restore 4-column width" : "Expand Materia Medica column for comfortable reading"}
                className={`hidden lg:inline-flex h-6 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer items-center ${
                  isMmExpanded
                    ? "border-[#C5A059] bg-[#C5A059] text-[#08170F]"
                    : "border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#C5A059]"
                }`}
              >
                {isMmExpanded ? "Normal" : "Widen MM"}
              </button>
              {inspectedProfile && (
                <button
                  type="button"
                  onClick={() => setInspectedProfile(null)}
                  className="lg:hidden p-1 text-[#5C6B62] hover:text-red-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {isLoadingProfile ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#5C6B62]">
                <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
                <span>Loading Vitalis Clinical Profile...</span>
              </div>
            ) : !inspectedProfile ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-[#5C6B62] dark:text-[#A3ACA7]">
                <FileText className="w-9 h-9 text-[#C5A059]/60 mb-2" />
                <p className="text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5]">
                  Tap Any Remedy to Verify Keynotes
                </p>
                <p className="text-[11px] mt-1 leading-relaxed">
                  Click any remedy abbreviation in a rubric or matrix column to read its unified{" "}
                  <strong>Vitalis Clinical Profile</strong> and Keynote Rubrics.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="pb-3 border-b border-[#E8E1D5] dark:border-white/10 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-sans font-bold text-base text-[#14221B] dark:text-[#FAF8F5]">
                        {inspectedProfile.remedy.name}
                      </h2>
                      <p className="text-xs text-[#0E7C7B] dark:text-[#2DD4BF] font-semibold">
                        {inspectedProfile.remedy.abbrev}
                        {inspectedProfile.remedy.alt ? ` • ${inspectedProfile.remedy.alt}` : ""}
                      </p>
                      {(inspectedProfile.remedy.kingdom ||
                        inspectedProfile.remedy.thermal ||
                        (inspectedProfile.remedy.miasms?.length || 0) > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {inspectedProfile.remedy.kingdom && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#C5A059]/15 border border-[#C5A059]/35 text-[10px] font-bold text-[#82611F] dark:text-[#E5C583]">
                              Kingdom: {inspectedProfile.remedy.kingdom}
                            </span>
                          )}
                          {inspectedProfile.remedy.family && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#0E7C7B]/12 border border-[#0E7C7B]/30 text-[10px] font-semibold text-[#0E7C7B] dark:text-[#2DD4BF]">
                              {inspectedProfile.remedy.family}
                            </span>
                          )}
                          {inspectedProfile.remedy.thermal && (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                inspectedProfile.remedy.thermal === "Hot"
                                  ? "bg-orange-500/15 text-orange-700 dark:text-orange-300"
                                  : inspectedProfile.remedy.thermal === "Chilly"
                                  ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                  : "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                              }`}
                            >
                              Thermal: {inspectedProfile.remedy.thermal}
                            </span>
                          )}
                          {(inspectedProfile.remedy.periodicMetadata || inspectedProfile.remedy.subkingdom) && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                              {inspectedProfile.remedy.subkingdom || "Taxonomy"}
                              {inspectedProfile.remedy.periodicMetadata?.series_row
                                ? ` • Periodic R${inspectedProfile.remedy.periodicMetadata.series_row}:C${inspectedProfile.remedy.periodicMetadata.group_column || "?"} (${inspectedProfile.remedy.periodicMetadata.element_symbols.join(", ")})`
                                : ""}
                            </span>
                          )}
                          {(inspectedProfile.remedy.miasms || []).map((m) => (
                            <span
                              key={m}
                              className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[10px] font-semibold text-[#5C6B62] dark:text-[#A3ACA7]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMode("rubric");
                        setFilterRemedyId(inspectedProfile.remedy.id);
                        setFilterRemedyQuery(inspectedProfile.remedy.abbrev);
                        setMobileTab("browse");
                      }}
                      className="px-2 py-1 rounded-lg border border-[#C5A059]/45 text-[10px] font-semibold text-[#967531] dark:text-[#E5C583] hover:bg-[#C5A059]/15 cursor-pointer shrink-0"
                    >
                      All Rubrics ({inspectedProfile.remedy.totalRubrics})
                    </button>
                  </div>

                  {/* Clinical Domain Filter Tabs */}
                  {inspectedProfile.clinicalSections.length > 0 && (() => {
                    const groups = Array.from(
                      new Set(inspectedProfile.clinicalSections.map((s) => s.group))
                    );
                    if (groups.length <= 1) return null;
                    return (
                      <div
                        role="tablist"
                        aria-label="Clinical Profile Domains"
                        className="flex flex-wrap gap-1 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] p-1"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={inspectorSectionGroup === "all"}
                          onClick={() => setInspectorSectionGroup("all")}
                          className={`h-7 px-2 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                            inspectorSectionGroup === "all"
                              ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                              : "text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
                          }`}
                        >
                          All ({inspectedProfile.clinicalSections.length})
                        </button>
                        {groups.map((grp) => {
                          const active = inspectorSectionGroup === grp;
                          return (
                            <button
                              key={grp}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setInspectorSectionGroup(grp)}
                              className={`h-7 px-2 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                                active
                                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5"
                              }`}
                            >
                              {grp}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Unified Clinical Materia Medica Content */}
                {(() => {
                  const visibleSections =
                    inspectorSectionGroup === "all"
                      ? inspectedProfile.clinicalSections
                      : inspectedProfile.clinicalSections.filter(
                          (s) => s.group === inspectorSectionGroup
                        );
                  if (visibleSections.length === 0) {
                    return (
                      <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                        No extended materia medica monograph for this remedy; review its Vitalis Keynote Rubrics below.
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-3">
                      {visibleSections.map((sec, idx) => (
                        <div key={idx} className="space-y-1">
                          {(sec.heading || sec.group) && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {inspectorSectionGroup === "all" && (
                                <span className="px-1.5 py-0.5 rounded bg-[#C5A059]/12 text-[9px] font-bold uppercase tracking-wider text-[#967531] dark:text-[#E5C583]">
                                  {sec.group}
                                </span>
                              )}
                              {sec.heading && sec.heading !== sec.group && (
                                <h3
                                  className={`font-sans font-bold uppercase tracking-wider text-[#C5A059] ${
                                    mmFontLevel === 0
                                      ? "text-[11px]"
                                      : mmFontLevel === 1
                                      ? "text-xs"
                                      : mmFontLevel === 2
                                      ? "text-[13px]"
                                      : "text-sm"
                                  }`}
                                >
                                  {sec.heading}
                                </h3>
                              )}
                            </div>
                          )}
                          <p
                            className={`text-[#2C3A33] dark:text-[#D5DDD8] leading-relaxed max-w-[75ch] ${
                              mmFontLevel === 0
                                ? "text-xs"
                                : mmFontLevel === 1
                                ? "text-[13.5px]"
                                : mmFontLevel === 2
                                ? "text-[15px]"
                                : "text-[17px]"
                            }`}
                          >
                            {renderHighlightedClinicalText(sec.content)}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* Vitalis Grade-3 Keynote Rubrics */}
                {inspectedProfile.keynoteRubrics.length > 0 && (
                  <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 space-y-1.5">
                    <h3 className="font-sans text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Vitalis Grade-3 Keynote Rubrics ({inspectedProfile.keynoteRubrics.length})
                    </h3>
                    <div className="space-y-1">
                      {inspectedProfile.keynoteRubrics.slice(0, 25).map((kr) => (
                        <button
                          key={kr.rubricId}
                          type="button"
                          onClick={() => {
                            setSearchMode("rubric");
                            setFilterRemedyId(0);
                            setActiveChapterId(kr.chapterId);
                            setMotherId(0);
                            setSearchQuery(kr.fullpath.split(",").slice(-2).join(" ").trim());
                            setMobileTab("browse");
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] dark:bg-white/[0.03] hover:bg-[#C5A059]/15 text-[11px] font-medium cursor-pointer"
                        >
                          {kr.fullpath}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Remedy Relationship Graph */}
                {inspectedProfile.relations && (
                  <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 space-y-2">
                    <h3 className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#C5A059]">
                      Remedy Relationships (Click to Cross-Inspect)
                    </h3>
                    {(
                      [
                        { label: "Complementary", list: inspectedProfile.relations.complementary, cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
                        { label: "Follows Well", list: inspectedProfile.relations.followsWell, cls: "bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF] border-[#0E7C7B]/30" },
                        { label: "Antidotes", list: inspectedProfile.relations.antidotes, cls: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30" },
                        { label: "Inimical", list: inspectedProfile.relations.inimical, cls: "bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/30" },
                        { label: "Compare", list: inspectedProfile.relations.compare, cls: "bg-black/5 dark:bg-white/10 text-[#4D5C53] dark:text-[#C8D1CC] border-[#E8E1D5] dark:border-white/15" },
                      ] as const
                    ).map((group) =>
                      group.list.length === 0 ? null : (
                        <div key={group.label} className="space-y-1">
                          <div className="text-[10px] font-bold text-[#5C6B62] dark:text-[#A3ACA7]">
                            {group.label}:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {group.list.map((rel) => (
                              <button
                                key={rel.remedyId}
                                type="button"
                                onClick={() => inspectRemedy({ remedyId: rel.remedyId, abbrev: rel.abbrev })}
                                title={rel.name}
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold hover:opacity-80 cursor-pointer ${group.cls}`}
                              >
                                {rel.abbrev}
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Side-by-Side Remedy Differential Modal */}
      {differentialEntries !== null && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-3xl border border-[#C5A059]/35 bg-white dark:bg-[#0D1310] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div>
                <h2 className="font-sans font-bold text-base text-[#14221B] dark:text-[#FAF8F5]">
                  Side-by-Side Remedy Differential
                </h2>
                <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] mt-0.5">
                  Comparing unique vs. shared clipboard coverage and differentiating Vitalis Grade-3 keynotes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDifferentialEntries(null)}
                className="p-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isLoadingDifferential ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs">
                <Loader2 className="w-5 h-5 animate-spin text-[#C5A059]" />
                <span>Computing differential differentiators...</span>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {differentialEntries.map((entry) => (
                  <div
                    key={entry.remedy.id}
                    className="rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.03] p-3.5 space-y-2.5"
                  >
                    <div className="border-b border-[#E8E1D5] dark:border-white/10 pb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDifferentialEntries(null);
                          inspectRemedy({ remedyId: entry.remedy.id, abbrev: entry.remedy.abbrev });
                        }}
                        className="font-bold text-sm text-[#0E7C7B] dark:text-[#2DD4BF] hover:underline cursor-pointer text-left"
                      >
                        {entry.remedy.name} ({entry.remedy.abbrev})
                      </button>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {entry.remedy.kingdom && (
                          <span className="px-1.5 py-0.5 rounded bg-[#C5A059]/15 text-[9px] font-bold text-[#82611F] dark:text-[#E5C583]">
                            {entry.remedy.kingdom}{entry.remedy.family ? ` · ${entry.remedy.family}` : ""}
                          </span>
                        )}
                        {entry.remedy.thermal && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-[9px] font-bold text-sky-700 dark:text-sky-300">
                            {entry.remedy.thermal}
                          </span>
                        )}
                      </div>
                    </div>

                    {entry.uniqueClipboardRubrics.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300 mb-1">
                          Unique on Clipboard ({entry.uniqueClipboardRubrics.length})
                        </div>
                        <ul className="space-y-1 text-[11px] text-[#2C3A33] dark:text-[#D5DDD8]">
                          {entry.uniqueClipboardRubrics.map((r) => (
                            <li key={r} className="bg-emerald-500/10 px-2 py-1 rounded-md">
                              {r}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {entry.uniqueGrade3Keynotes.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 mb-1">
                          Unique Grade-3 Keynotes
                        </div>
                        <ul className="space-y-1 text-[11px] text-[#4D5C53] dark:text-[#B8C2BC]">
                          {entry.uniqueGrade3Keynotes.slice(0, 6).map((kr) => (
                            <li key={kr.rubricId} className="bg-white dark:bg-black/25 px-2 py-1 rounded-md border border-[#E8E1D5]/60 dark:border-white/5">
                              {kr.fullpath}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {entry.clinicalSummary && (
                      <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] leading-relaxed border-t border-[#E8E1D5] dark:border-white/10 pt-2">
                        {entry.clinicalSummary}...
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Save Repertorization to Patient Consultation Modal */}
      {patientModalRemedy && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl border border-[#C5A059]/35 bg-white dark:bg-[#0D1310] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-sans font-bold text-base text-[#14221B] dark:text-[#FAF8F5]">
                  Save Remedy & Repertorization to Patient
                </h2>
                <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] mt-0.5">
                  Selected: <strong>{patientModalRemedy.name}</strong> ({patientModalRemedy.abbrev}) • Covers {patientModalRemedy.coveredCount}/{analysisItems.length} rubrics
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPatientModalRemedy(null)}
                className="p-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isLoadingPatients ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs">
                <Loader2 className="w-4 h-4 animate-spin text-[#C5A059]" />
                <span>Loading patient list...</span>
              </div>
            ) : patients.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#FAF8F5] dark:bg-white/5 text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                No saved patients found yet. Create a patient first on the Patients dashboard.
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                    Select Patient
                  </label>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-xs font-semibold"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.patientNo}) — {p.diagnosis || "General"}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                    Prescription & Potency
                  </label>
                  <input
                    type="text"
                    value={potencyNote}
                    onChange={(e) => setPotencyNote(e.target.value)}
                    placeholder="e.g. Arsenicum Album 200CH BD × 5 days"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savePatientAsRevisit}
                    onChange={(e) => setSavePatientAsRevisit(e.target.checked)}
                    className="rounded accent-[#0E7C7B]"
                  />
                  <span>Record as a new follow-up / consultation entry in visit history</span>
                </label>

                {patientSaveFeedback && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    {patientSaveFeedback}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPatientModalRemedy(null)}
                    className="h-9 px-4 rounded-xl border border-[#E8E1D5] dark:border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToPatient}
                    disabled={isSavingToPatient || !selectedPatientId}
                    className="h-9 px-4 rounded-xl bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingToPatient ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Save to Patient Record</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
