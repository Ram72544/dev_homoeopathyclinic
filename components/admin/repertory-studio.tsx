"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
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
  Compass,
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
  BoerickeMmChapter,
  CaseClipboard,
  ClipboardRubricItem,
  MmSearchHit,
  RepertoryAnalysisStrategy,
  RepertoryChapter,
  RepertoryRemedy,
  RepertoryRubricNode,
  RepertoryStats,
} from "@/lib/repertory-types";
import type { PatientRecord } from "@/lib/patient-types";

const CLIPBOARDS_STORAGE_KEY = "clinic_repertory_clipboards_v1";

function renderBoerickeFormattedText(text: string) {
  // Parse *italicized keynotes* safely into React spans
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
  const [allRemedies, setAllRemedies] = useState<RepertoryRemedy[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<number>(0);
  const [motherId, setMotherId] = useState<number>(0);
  const [ancestors, setAncestors] = useState<Array<{ id: number; path: string }>>([]);
  const [rubrics, setRubrics] = useState<RepertoryRubricNode[]>([]);
  const [totalInBranch, setTotalInBranch] = useState<number>(0);
  const [branchOffset, setBranchOffset] = useState<number>(0);
  const [isLoadingTree, setIsLoadingTree] = useState<boolean>(true);
  const [treeError, setTreeError] = useState<string | null>(null);

  // Search & filters
  const [searchMode, setSearchMode] = useState<"rubric" | "mm">("rubric");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchTerms, setSearchTerms] = useState<string[]>([]);
  const [searchMatchMode, setSearchMatchMode] = useState<"or" | "and">("or");
  const [searchChapterId, setSearchChapterId] = useState<number>(0);
  const [filterRemedyQuery, setFilterRemedyQuery] = useState<string>("");
  const [filterRemedyId, setFilterRemedyId] = useState<number>(0);
  const [minGradeFilter, setMinGradeFilter] = useState<1 | 2 | 3>(1);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchTotal, setSearchTotal] = useState<number>(0);
  const [mmHits, setMmHits] = useState<MmSearchHit[]>([]);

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
  const [totalMatrixCandidates, setTotalMatrixCandidates] = useState<number>(0);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);

  // Mobile/Tablet view switch (Desktop shows split panels simultaneously)
  const [mobileTab, setMobileTab] = useState<"browse" | "matrix" | "mm">("browse");

  // Remedy Materia Medica Inspector Drawer
  const [inspectedProfile, setInspectedProfile] = useState<{
    remedy: RepertoryRemedy;
    boericke: BoerickeMmChapter | null;
    keynoteRubrics: Array<{
      rubricId: number;
      chapterId: number;
      fullpath: string;
      grade: 3 | 2;
    }>;
  } | null>(null);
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
  const clipboardsHydratedRef = useRef<boolean>(false);

  // Hydrate persisted clipboards from localStorage on mount without overwriting before read
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(CLIPBOARDS_STORAGE_KEY);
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
      localStorage.setItem(CLIPBOARDS_STORAGE_KEY, JSON.stringify(clipboards));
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
        setAllRemedies(data.remedies || []);
        setActiveChapterId(data.initialChapterId || 0);
        setRubrics(data.initialRubrics || []);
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
    async (opts: { chapterId: number; motherId: number; offset?: number }) => {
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
        setAncestors(data.ancestors || []);
        setRubrics(data.items || []);
        setTotalInBranch(data.total || 0);
        setBranchOffset(data.offset || 0);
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
    effectiveSearchQueries.length > 0 || filterRemedyId > 0 || minGradeFilter > 1;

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

    searchTimerRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const params = new URLSearchParams({
          action: "search",
          mode: searchMode,
          q: effectiveSearchQueries.join(" ; "),
          matchMode: searchMatchMode,
        });
        for (const t of effectiveSearchQueries) {
          params.append("term", t);
        }
        if (searchMode === "rubric") {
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
        const res = await fetch(`/api/admin/repertory?${params.toString()}`);
        if (!res.ok) throw new Error("Search failed");
        const data = await res.json();
        if (searchMode === "mm") {
          setMmHits(data.items || []);
        } else {
          setMmHits([]);
          setRubrics(data.items || []);
          setSearchTotal(data.totalMatches || 0);
        }
      } catch {
        // Keep previous results on transient network error
      } finally {
        setIsSearching(false);
      }
    }, 200);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [
    hasActiveSearch,
    searchMode,
    effectiveSearchQueries,
    searchMatchMode,
    searchChapterId,
    activeChapterId,
    filterRemedyId,
    minGradeFilter,
  ]);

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

  // Re-run RadarOpus Repertorization Matrix whenever clipboard items, strategy, or minCovered change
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
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setMatrixResults(data.results || []);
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
  }, [analysisItems, strategy, minCovered]);

  const clipboardRubricIds = new Set(
    (activeClipboard?.items || []).map((i) => i.rubricId)
  );

  function addOrToggleRubric(node: RepertoryRubricNode) {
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
  }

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

  async function inspectRemedy(opts: { remedyId?: number; abbrev?: string }) {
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
          remedy: data.remedy,
          boericke: data.boericke || null,
          keynoteRubrics: data.keynoteRubrics || [],
        });
      }
    } finally {
      setIsLoadingProfile(false);
    }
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
      const rubricSummary = analysisItems
        .map(
          (r) =>
            `• ${r.fullpath} [×${r.weight}${r.eliminating ? ", Eliminating" : ""}]`
        )
        .join("\n");
      const topSummary = effectiveMatrixResults
        .slice(0, 5)
        .map((m) => `${m.abbrev} (${m.coveredCount}/${analysisItems.length}, Score ${m.totalScore})`)
        .join(", ");

      const visitNotes = `Repertorization (${strategy}): ${topSummary}\nSelected Rubrics:\n${rubricSummary}`;

      const res = await fetch("/api/admin/patients", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: patient.id,
          isRevisit: savePatientAsRevisit,
          visitDate: new Date().toISOString().slice(0, 10),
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
  const effectiveSearchTotal = hasActiveSearch ? searchTotal : 0;
  const effectiveMatrixResults = analysisItems.length > 0 ? matrixResults : [];
  const effectiveTotalCandidates =
    analysisItems.length > 0 ? totalMatrixCandidates : 0;

  const matchingFilterRemedies = filterRemedyQuery.trim()
    ? allRemedies
        .filter((r) => {
          const q = filterRemedyQuery.trim().toLowerCase();
          return (
            r.abbrev.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q)
          );
        })
        .slice(0, 8)
    : [];

  const activeChapter = chapters.find((c) => c.id === activeChapterId);

  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#070908] text-[#14221B] dark:text-[#FAF8F5] overflow-hidden font-sans">
      {/* Top Studio Header */}
      <header className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-[#E8E1D5] dark:border-[#C5A059]/25 bg-white/95 dark:bg-[#0B100D]/95 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2.5 z-30">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href="/admin"
            className="h-9 px-3 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-white/5 hover:border-[#C5A059] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C5A059]" />
            <span className="hidden sm:inline">Patients</span>
          </Link>

          <Link
            href="/admin/study-material"
            className="h-9 px-3 rounded-xl border border-[#0E7C7B]/35 bg-[#0E7C7B]/10 hover:bg-[#0E7C7B]/20 text-[#0E7C7B] dark:text-[#2DD4BF] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Study Books</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#C5A059] shrink-0" />
              <h1 className="font-sans font-bold text-sm sm:text-base truncate text-[#14221B] dark:text-[#FAF8F5]">
                Vitalis · Homoeopathic Repertory
              </h1>
            </div>
            {stats && (
              <p className="text-[10px] sm:text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] truncate">
                {stats.rubricCount.toLocaleString()} Rubrics •{" "}
                {stats.remedyLinkCount.toLocaleString()} Weighted Entries •{" "}
                {stats.remedyCount.toLocaleString()} Remedies •{" "}
                {stats.mmChapterCount} Boericke MM
              </p>
            )}
          </div>
        </div>

        {/* Center Command Search Bar (Rubrics + Boericke Materia Medica) */}
        <div className="flex flex-wrap items-center gap-1.5 flex-1 max-w-2xl">
          <div className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#070908] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchMode("rubric")}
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
              onClick={() => setSearchMode("mm")}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                searchMode === "mm"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F]"
                  : "text-[#5C6B62] dark:text-[#A3ACA7]"
              }`}
            >
              Materia Medica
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
                      : 'Search rubrics (press Enter or , to add multiple)...'
                    : 'Search Boericke MM (e.g. "throbbing headache", "better warmth")...'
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

      {/* Main Workspace: Responsive 4-Column Split (Chapters | Rubrics | Matrix | Boericke MM) */}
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
        {/* Column 1: 41 Classical Chapters Rail */}
        {isChaptersOpen && (
          <>
            <aside
              className={`${
                mobileTab === "browse" ? "flex" : "hidden"
              } lg:flex w-40 sm:w-48 lg:w-[var(--ch-pct)] lg:min-w-[155px] lg:max-w-[300px] shrink-0 border-r border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex-col overflow-hidden`}
            >
              <div className="px-3 py-2.5 border-b border-[#E8E1D5] dark:border-white/10 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059]">
                  Chapters ({chapters.length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsChaptersOpen(false)}
                  title="Collapse Chapters rail to gain reading space"
                  className="hidden lg:inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold text-[#5C6B62] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Hide
                </button>
              </div>

          {/* Reverse Remedy Filter */}
          <div className="p-2 border-b border-[#E8E1D5] dark:border-white/10 space-y-1">
            <input
              type="text"
              value={filterRemedyQuery}
              onChange={(e) => setFilterRemedyQuery(e.target.value)}
              placeholder="Filter by remedy (e.g. Ars.)"
              className="w-full h-7 px-2.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[11px] focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
            />
            {filterRemedyId > 0 && (
              <div className="flex items-center justify-between px-2 py-1 rounded-md bg-[#0E7C7B]/15 text-[#0E7C7B] dark:text-[#2DD4BF] text-[10px] font-semibold">
                <span>
                  Only:{" "}
                  {allRemedies.find((r) => r.id === filterRemedyId)?.abbrev}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFilterRemedyId(0);
                    setFilterRemedyQuery("");
                    loadBranch({ chapterId: activeChapterId, motherId });
                  }}
                  className="cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {matchingFilterRemedies.length > 0 && filterRemedyId === 0 && (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#111814] shadow-lg divide-y divide-black/5 dark:divide-white/5">
                {matchingFilterRemedies.map((rem) => (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => {
                      setFilterRemedyId(rem.id);
                      setFilterRemedyQuery(rem.abbrev);
                    }}
                    className="w-full px-2 py-1 text-left text-[11px] hover:bg-[#C5A059]/15 flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-bold">{rem.abbrev}</span>
                    <span className="text-[10px] opacity-70 truncate ml-1">
                      {rem.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
            {hasActiveSearch && searchMode === "rubric" && (
              <button
                type="button"
                onClick={() => setSearchChapterId(0)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                  leftFontLevel === 0
                    ? "text-xs"
                    : leftFontLevel === 1
                    ? "text-[13px]"
                    : leftFontLevel === 2
                    ? "text-sm py-2"
                    : "text-[15px] py-2"
                } ${
                  searchChapterId === 0
                    ? "bg-[#0E7C7B] text-white font-semibold"
                    : "text-[#14221B] dark:text-[#D5DDD8] hover:bg-black/5 dark:hover:bg-white/5"
                }`}
              >
                <span className="truncate">All Chapters</span>
                <span
                  className={`text-[10px] ml-1 shrink-0 ${
                    searchChapterId === 0 ? "opacity-80" : "text-[#5C6B62] dark:text-[#808A85]"
                  }`}
                >
                  {chapters.length}
                </span>
              </button>
            )}
            {chapters.map((ch) => {
              const isSearchScoping = hasActiveSearch && searchMode === "rubric";
              const active = isSearchScoping
                ? ch.id === searchChapterId
                : ch.id === activeChapterId && !hasActiveSearch;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    if (isSearchScoping) {
                      setSearchChapterId(ch.id === searchChapterId ? 0 : ch.id);
                      return;
                    }
                    setSearchQuery("");
                    setSearchTerms([]);
                    setSearchChapterId(0);
                    setFilterRemedyId(0);
                    setFilterRemedyQuery("");
                    setActiveChapterId(ch.id);
                    setMotherId(0);
                    loadBranch({ chapterId: ch.id, motherId: 0, offset: 0 });
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                    leftFontLevel === 0
                      ? "text-xs"
                      : leftFontLevel === 1
                      ? "text-[13px]"
                      : leftFontLevel === 2
                      ? "text-sm py-2"
                      : "text-[15px] py-2"
                  } ${
                    active
                      ? isSearchScoping
                        ? "bg-[#0E7C7B] text-white font-semibold"
                        : "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] font-semibold"
                      : "text-[#14221B] dark:text-[#D5DDD8] hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                >
                  <span className="truncate">{ch.name}</span>
                  <span
                    className={`text-[10px] ml-1 shrink-0 ${
                      active ? "opacity-80" : "text-[#5C6B62] dark:text-[#808A85]"
                    }`}
                  >
                    {ch.rubricCount}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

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

        {/* Column 2: Rubrics Tree & Search Results / Boericke MM Search */}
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
                  {searchMode === "mm"
                    ? `Boericke Materia Medica Matches (${effectiveMmHits.length})`
                    : `Rubric Matches (${effectiveSearchTotal.toLocaleString()})`}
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
                {isSearching && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />}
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
                className={`hidden lg:inline-flex h-7 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer items-center ${
                  isLeftExpanded
                    ? "border-[#0E7C7B] bg-[#0E7C7B]/12 text-[#0E7C7B] dark:text-[#2DD4BF]"
                    : "border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[#5C6B62] dark:text-[#A3ACA7]"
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

          {/* List Body */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#E8E1D5]/70 dark:divide-white/5">
            {isLoadingTree ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#5C6B62]">
                <Loader2 className="w-6 h-6 animate-spin text-[#C5A059]" />
                <span>Loading repertory rubrics...</span>
              </div>
            ) : treeError ? (
              <div className="p-6 text-sm text-red-600 dark:text-red-400">
                {treeError}
              </div>
            ) : searchMode === "mm" && hasActiveSearch ? (
              effectiveMmHits.length === 0 ? (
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
                        onClick={() => inspectRemedy({ remedyId: hit.remedyId, abbrev: hit.abbrev })}
                        className="text-left group cursor-pointer"
                      >
                        <span className="font-bold text-sm text-[#0E7C7B] dark:text-[#2DD4BF] group-hover:underline">
                          {hit.remedyName} ({hit.abbrev})
                        </span>
                        <span className="ml-2 text-[11px] font-semibold text-[#C5A059]">
                          [{hit.sectionHeading || "Overview"}]
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => inspectRemedy({ remedyId: hit.remedyId, abbrev: hit.abbrev })}
                        className="px-2.5 py-1 rounded-lg border border-[#C5A059]/40 text-[11px] font-semibold hover:bg-[#C5A059]/15 cursor-pointer shrink-0"
                      >
                        Read Full MM
                      </button>
                    </div>
                    <p
                      className={`text-[#3D4B43] dark:text-[#C8D1CC] mt-1.5 leading-relaxed ${
                        leftFontLevel === 0
                          ? "text-xs"
                          : leftFontLevel === 1
                          ? "text-sm"
                          : leftFontLevel === 2
                          ? "text-[15px]"
                          : "text-base"
                      }`}
                    >
                      {renderBoerickeFormattedText(hit.snippet)}
                    </p>
                  </div>
                ))
              )
            ) : rubrics.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                No matching rubrics found. Try broader words (e.g.{" "}
                <code>pain stomach burning</code>).
              </div>
            ) : (
              rubrics.map((node) => {
                const inClipboard = clipboardRubricIds.has(node.id);
                return (
                  <div
                    key={node.id}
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
                              onClick={() => {
                                setSearchQuery("");
                                setSearchTerms([]);
                                setActiveChapterId(node.chapterId);
                                setMotherId(node.id);
                                loadBranch({
                                  chapterId: node.chapterId,
                                  motherId: node.id,
                                  offset: 0,
                                });
                              }}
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
                                  inspectRemedy({
                                    remedyId: r.remedyId,
                                    abbrev: r.abbrev,
                                  })
                                }
                                title={`${r.name} (Grade ${r.grade}) — click to read Boericke MM`}
                                className={`hover:underline cursor-pointer transition-colors ${
                                  r.grade === 3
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
                        onClick={() => addOrToggleRubric(node)}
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
              })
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

        {/* Column 3: Multi-Clipboard + RadarOpus Repertorization Matrix */}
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
                  Click <strong>+ Take</strong> on any symptom rubric from Chapters or Search to build your live RadarOpus repertorization grid.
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
                  <div className="px-3 py-2 border-b border-[#E8E1D5] dark:border-white/10 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-[#C5A059]">
                      Top Ranked Remedies ({effectiveTotalCandidates} Matching)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isAnalyzing && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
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
                                  title={`${col.name} — Click to read Boericke Materia Medica`}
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

        {/* Column 4: Boericke Materia Medica & Keynote Confirmation Inspector */}
        <aside
          className={`${
            mobileTab === "mm" ? "flex" : "hidden"
          } lg:flex w-full lg:w-[var(--mm-pct)] lg:min-w-[260px] shrink-0 bg-white dark:bg-[#0B100D] flex-col overflow-hidden`}
        >
          <div className="px-3.5 py-2 border-b border-[#E8E1D5] dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]/70 dark:bg-[#0E1411]">
            <div className="flex items-center gap-1.5 min-w-0">
              <FlaskConical className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059] truncate">
                Materia Medica Confirmation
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
                <span>Loading Boericke Materia Medica...</span>
              </div>
            ) : !inspectedProfile ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-[#5C6B62] dark:text-[#A3ACA7]">
                <FileText className="w-9 h-9 text-[#C5A059]/60 mb-2" />
                <p className="text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5]">
                  Tap Any Remedy to Verify Keynotes
                </p>
                <p className="text-[11px] mt-1 leading-relaxed">
                  Click any remedy abbreviation in a rubric or matrix column to read its complete{" "}
                  <strong>Boericke Pocket Manual</strong> profile and Grade-3 Keynotes.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="pb-3 border-b border-[#E8E1D5] dark:border-white/10">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-sans font-bold text-base text-[#14221B] dark:text-[#FAF8F5]">
                        {inspectedProfile.remedy.name}
                      </h2>
                      <p className="text-xs text-[#0E7C7B] dark:text-[#2DD4BF] font-semibold">
                        {inspectedProfile.remedy.abbrev}
                        {inspectedProfile.remedy.alt ? ` • ${inspectedProfile.remedy.alt}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterRemedyId(inspectedProfile.remedy.id);
                        setFilterRemedyQuery(inspectedProfile.remedy.abbrev);
                        setMobileTab("browse");
                      }}
                      className="px-2 py-1 rounded-lg border border-[#C5A059]/45 text-[10px] font-semibold text-[#967531] dark:text-[#E5C583] hover:bg-[#C5A059]/15 cursor-pointer shrink-0"
                    >
                      All Rubrics ({inspectedProfile.remedy.totalRubrics})
                    </button>
                  </div>
                </div>

                {/* Boericke Materia Medica Sections */}
                {inspectedProfile.boericke ? (
                  <div className="space-y-3">
                    {inspectedProfile.boericke.sections.map((sec, idx) => (
                      <div key={idx} className="space-y-1">
                        {sec.heading && (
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
                        <p
                          className={`text-[#2C3A33] dark:text-[#D5DDD8] leading-relaxed ${
                            mmFontLevel === 0
                              ? "text-xs"
                              : mmFontLevel === 1
                              ? "text-[13.5px]"
                              : mmFontLevel === 2
                              ? "text-[15px]"
                              : "text-[17px]"
                          }`}
                        >
                          {renderBoerickeFormattedText(sec.content)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                    No Boericke Pocket Manual section for this rare remedy; review its classical Grade-3 rubrics below or open Kent’s Lectures in Study Books.
                  </p>
                )}

                {/* Grade-3 Keynote Rubrics */}
                {inspectedProfile.keynoteRubrics.length > 0 && (
                  <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 space-y-1.5">
                    <h3 className="font-sans text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Keynote Grade-3 Rubrics ({inspectedProfile.keynoteRubrics.length})
                    </h3>
                    <div className="space-y-1">
                      {inspectedProfile.keynoteRubrics.slice(0, 25).map((kr) => (
                        <button
                          key={kr.rubricId}
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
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
              </div>
            )}
          </div>
        </aside>
      </div>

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
