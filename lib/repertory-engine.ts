import fs from "fs";
import path from "path";
import zlib from "zlib";
import type {
  AnalyzedRemedyColumn,
  BoerickeMmChapter,
  MmSearchHit,
  RepertoryAnalysisStrategy,
  RepertoryChapter,
  RepertoryRemedy,
  RepertoryRubricNode,
  RepertoryStats,
  RubricRemedyEntry,
} from "./repertory-types";

type RawRubricTuple = [
  number, // 0: id
  number, // 1: motherId (-1 if root)
  number, // 2: isMother (0|1)
  number, // 3: chapterId
  string, // 4: fullpath
  string, // 5: leaf path
  number, // 6: childCount
];

interface RawRepertoryJson {
  source: string;
  chapters: Array<{ id: number; name: string }>;
  remedies: Array<{ id: number; abbrev: string; name: string; alt: string }>;
  remedyRubricTotals: Record<string, number>;
  rubrics: RawRubricTuple[];
  rr: Record<string, number[]>;
}

interface RawMmJson {
  source: string;
  chapters: BoerickeMmChapter[];
}

interface IndexedEngine {
  stats: RepertoryStats;
  chapters: RepertoryChapter[];
  remedies: RepertoryRemedy[];
  remedyById: Map<number, RepertoryRemedy>;
  remedyByAbbrev: Map<string, RepertoryRemedy>;
  rubricById: Map<number, RawRubricTuple>;
  childrenByMother: Map<number, RawRubricTuple[]>;
  rootsByChapter: Map<number, RawRubricTuple[]>;
  rubricSearchList: Array<{
    tuple: RawRubricTuple;
    lowerPath: string;
  }>;
  rrMap: Map<number, number[]>;
  mmByRemedyId: Map<number, BoerickeMmChapter>;
  mmSearchList: Array<{
    remedyId: number;
    abbrev: string;
    remedyName: string;
    chapterHeading: string;
    sectionHeading: string;
    content: string;
    lowerText: string;
  }>;
}

const globalForRep = globalThis as typeof globalThis & {
  __repertoryEngine?: IndexedEngine;
};

function cleanAltNames(rawAlt: string): string {
  if (!rawAlt) return "";
  const trimmed = rawAlt.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return trimmed
      .slice(1, -1)
      .split(",")
      .map((s) => s.trim().replace(/^"(.*)"$/, "$1"))
      .filter(Boolean)
      .join(", ");
  }
  return trimmed;
}

const KENT_TOKEN_SYNONYMS: Record<string, string[]> = {
  headache: ["head, pain"],
  headaches: ["head, pain"],
  backache: ["back, pain"],
  toothache: ["teeth, pain"],
  earache: ["ear, pain"],
  stomachache: ["stomach, pain"],
};

function pathMatchesToken(lowerPath: string, token: string): boolean {
  if (lowerPath.includes(token)) return true;
  const alts = KENT_TOKEN_SYNONYMS[token];
  if (!alts) return false;
  return alts.some((alt) => lowerPath.includes(alt));
}

function loadEngine(): IndexedEngine {
  if (globalForRep.__repertoryEngine) {
    return globalForRep.__repertoryEngine;
  }

  const dataDir = path.join(process.cwd(), "data", "repertory");
  const repRaw: RawRepertoryJson = JSON.parse(
    zlib
      .gunzipSync(
        fs.readFileSync(path.join(dataDir, "repertory-publicum.json.gz"))
      )
      .toString("utf8")
  );
  const mmRaw: RawMmJson = JSON.parse(
    zlib
      .gunzipSync(fs.readFileSync(path.join(dataDir, "boericke-mm.json.gz")))
      .toString("utf8")
  );

  const mmByRemedyId = new Map<number, BoerickeMmChapter>();
  for (const ch of mmRaw.chapters) {
    if (ch.remedyId > 0) {
      mmByRemedyId.set(ch.remedyId, ch);
    }
  }

  const remedies: RepertoryRemedy[] = repRaw.remedies.map((r) => ({
    id: r.id,
    abbrev: r.abbrev,
    name: r.name,
    alt: cleanAltNames(r.alt),
    totalRubrics: repRaw.remedyRubricTotals[String(r.id)] || 0,
    hasBoerickeMm: mmByRemedyId.has(r.id),
  }));

  const remedyById = new Map<number, RepertoryRemedy>();
  const remedyByAbbrev = new Map<string, RepertoryRemedy>();
  for (const r of remedies) {
    remedyById.set(r.id, r);
    remedyByAbbrev.set(r.abbrev.toLowerCase(), r);
  }

  const rubricById = new Map<number, RawRubricTuple>();
  const childrenByMother = new Map<number, RawRubricTuple[]>();
  const rootsByChapter = new Map<number, RawRubricTuple[]>();
  const chapterCounts = new Map<number, number>();
  const rubricSearchList: IndexedEngine["rubricSearchList"] = [];

  for (const t of repRaw.rubrics) {
    const [id, motherId, , chapterId, fullpath] = t;
    rubricById.set(id, t);
    chapterCounts.set(chapterId, (chapterCounts.get(chapterId) || 0) + 1);
    rubricSearchList.push({ tuple: t, lowerPath: fullpath.toLowerCase() });

    if (motherId <= 0) {
      const arr = rootsByChapter.get(chapterId) || [];
      arr.push(t);
      rootsByChapter.set(chapterId, arr);
    } else {
      const arr = childrenByMother.get(motherId) || [];
      arr.push(t);
      childrenByMother.set(motherId, arr);
    }
  }

  // Note: some chapters store top-level rubrics as direct children of a single root node (e.g. "Mind")
  for (const ch of repRaw.chapters) {
    const roots = rootsByChapter.get(ch.id) || [];
    if (roots.length === 1) {
      const topId = roots[0][0];
      const level1 = childrenByMother.get(topId) || [];
      if (level1.length > 0) {
        rootsByChapter.set(ch.id, level1);
      }
    }
  }

  const rrMap = new Map<number, number[]>();
  let totalLinks = 0;
  for (const [k, arr] of Object.entries(repRaw.rr)) {
    rrMap.set(Number(k), arr);
    totalLinks += arr.length / 2;
  }

  const chapters: RepertoryChapter[] = repRaw.chapters.map((c) => ({
    id: c.id,
    name: c.name,
    rubricCount: chapterCounts.get(c.id) || 0,
  }));

  const mmSearchList: IndexedEngine["mmSearchList"] = [];
  for (const ch of mmRaw.chapters) {
    const rem = ch.remedyId > 0 ? remedyById.get(ch.remedyId) : undefined;
    for (const sec of ch.sections) {
      const combined = `${ch.heading} ${sec.heading} ${sec.content}`.toLowerCase();
      mmSearchList.push({
        remedyId: ch.remedyId,
        abbrev: rem?.abbrev || ch.heading.split(/\s+/)[0],
        remedyName: rem?.name || ch.heading,
        chapterHeading: ch.heading,
        sectionHeading: sec.heading,
        content: sec.content,
        lowerText: combined,
      });
    }
  }

  const activeRemedyCount = remedies.filter((r) => r.totalRubrics > 0).length;

  const engine: IndexedEngine = {
    stats: {
      source: repRaw.source,
      mmSource: mmRaw.source,
      chapterCount: chapters.length,
      rubricCount: repRaw.rubrics.length,
      remedyLinkCount: totalLinks,
      remedyCount: remedies.length,
      activeRemedyCount,
      mmChapterCount: mmRaw.chapters.length,
    },
    chapters,
    remedies,
    remedyById,
    remedyByAbbrev,
    rubricById,
    childrenByMother,
    rootsByChapter,
    rubricSearchList,
    rrMap,
    mmByRemedyId,
    mmSearchList,
  };

  globalForRep.__repertoryEngine = engine;
  return engine;
}

function hydrateRubricNode(
  eng: IndexedEngine,
  tuple: RawRubricTuple,
  remedyLimit = 220,
  minGrade: 1 | 2 | 3 = 1
): RepertoryRubricNode {
  const [id, motherId, isMother, chapterId, fullpath, leafPath, childCount] = tuple;
  const flat = eng.rrMap.get(id) || [];
  const remedies: RubricRemedyEntry[] = [];

  for (let i = 0; i < flat.length; i += 2) {
    const remId = flat[i];
    const grade = flat[i + 1] as 1 | 2 | 3;
    if (grade < minGrade) continue;
    const rem = eng.remedyById.get(remId);
    if (!rem) continue;
    remedies.push({
      remedyId: remId,
      abbrev: rem.abbrev,
      name: rem.name,
      grade,
    });
  }

  // Sort ALL qualifying remedies classic RadarOpus style: Grade 3 -> Grade 2 -> Grade 1, then alphabetical
  remedies.sort(
    (a, b) => b.grade - a.grade || a.abbrev.localeCompare(b.abbrev)
  );

  const matchingTotal = remedies.length;

  return {
    id,
    motherId,
    isMother: isMother === 1 || childCount > 0,
    chapterId,
    fullpath,
    path: leafPath,
    childCount,
    remedyCount: matchingTotal,
    remedies: remedies.slice(0, remedyLimit),
  };
}

export function getRepertoryInitData() {
  const eng = loadEngine();
  const mindChapter =
    eng.chapters.find((c) => c.name.toLowerCase() === "mind") || eng.chapters[0];
  const initialRoots = (eng.rootsByChapter.get(mindChapter.id) || [])
    .slice(0, 80)
    .map((t) => hydrateRubricNode(eng, t, 80));

  return {
    stats: eng.stats,
    chapters: eng.chapters,
    remedies: eng.remedies.filter((r) => r.totalRubrics > 0 || r.hasBoerickeMm),
    initialChapterId: mindChapter.id,
    initialRubrics: initialRoots,
  };
}

export function getRubricChildren(opts: {
  chapterId?: number;
  motherId?: number;
  offset?: number;
  limit?: number;
}) {
  const eng = loadEngine();
  const offset = Math.max(0, opts.offset || 0);
  const limit = Math.min(200, Math.max(1, opts.limit || 100));

  let sourceList: RawRubricTuple[] = [];
  if (opts.motherId && opts.motherId > 0) {
    sourceList = eng.childrenByMother.get(opts.motherId) || [];
  } else if (opts.chapterId && opts.chapterId > 0) {
    sourceList = eng.rootsByChapter.get(opts.chapterId) || [];
  }

  const slice = sourceList.slice(offset, offset + limit);
  const ancestorTrail: Array<{ id: number; path: string }> = [];
  if (opts.motherId && opts.motherId > 0) {
    let cur: RawRubricTuple | undefined = eng.rubricById.get(opts.motherId);
    let safety = 0;
    while (cur && cur[1] > 0 && safety < 12) {
      ancestorTrail.unshift({ id: cur[0], path: cur[5] || cur[4] });
      cur = eng.rubricById.get(cur[1]);
      safety++;
    }
  }

  return {
    total: sourceList.length,
    offset,
    ancestors: ancestorTrail,
    items: slice.map((t) => hydrateRubricNode(eng, t, 140)),
  };
}

export function searchRubrics(opts: {
  q: string;
  queries?: string[];
  matchMode?: "and" | "or";
  chapterId?: number;
  remedyId?: number;
  minGrade?: 1 | 2 | 3;
  limit?: number;
}) {
  const eng = loadEngine();
  const limit = Math.min(160, Math.max(1, opts.limit || 80));

  // Build query groups from explicit `queries` array or semicolon/pipe-separated `q`
  const rawGroups = (
    opts.queries && opts.queries.length > 0
      ? opts.queries
      : opts.q.split(/[;|]+/)
  )
    .map((g) => g.trim().toLowerCase())
    .filter(Boolean);

  const parsedGroups = rawGroups.map((g) => {
    const tokens = g.split(/\s+/).filter(Boolean);
    return {
      raw: g,
      includeTokens: tokens.filter((t) => !t.startsWith("-")),
      excludeTokens: tokens
        .filter((t) => t.startsWith("-") && t.length > 1)
        .map((t) => t.slice(1)),
    };
  });

  const matchMode: "and" | "or" =
    opts.matchMode === "and" || parsedGroups.length <= 1 ? "and" : "or";

  const results: Array<{ tuple: RawRubricTuple; score: number }> = [];
  const minGrade = opts.minGrade || 1;

  for (const entry of eng.rubricSearchList) {
    const t = entry.tuple;
    if (opts.chapterId && opts.chapterId > 0 && t[3] !== opts.chapterId) {
      continue;
    }

    let matchedGroups = 0;
    let endsWithBoost = 0;

    if (parsedGroups.length === 0) {
      matchedGroups = 1;
    } else {
      for (const grp of parsedGroups) {
        let ok = true;
        for (const inc of grp.includeTokens) {
          if (!pathMatchesToken(entry.lowerPath, inc)) {
            ok = false;
            break;
          }
        }
        if (ok) {
          for (const exc of grp.excludeTokens) {
            if (pathMatchesToken(entry.lowerPath, exc)) {
              ok = false;
              break;
            }
          }
        }
        if (ok) {
          matchedGroups += 1;
          if (
            grp.includeTokens.length > 0 &&
            entry.lowerPath.endsWith(grp.includeTokens[0])
          ) {
            endsWithBoost = Math.max(endsWithBoost, 250);
          }
        }
      }

      if (matchMode === "and" && matchedGroups < parsedGroups.length) {
        continue;
      }
      if (matchMode === "or" && matchedGroups === 0) {
        continue;
      }
    }

    if (opts.remedyId && opts.remedyId > 0) {
      const flat = eng.rrMap.get(t[0]);
      if (!flat) continue;
      let matchedGrade = 0;
      for (let i = 0; i < flat.length; i += 2) {
        if (flat[i] === opts.remedyId && flat[i + 1] >= minGrade) {
          matchedGrade = flat[i + 1];
          break;
        }
      }
      if (!matchedGrade) continue;
    } else if (minGrade > 1) {
      const flat = eng.rrMap.get(t[0]);
      if (!flat) continue;
      let hasMinGrade = false;
      for (let i = 0; i < flat.length; i += 2) {
        if (flat[i + 1] >= minGrade) {
          hasMinGrade = true;
          break;
        }
      }
      if (!hasMinGrade) continue;
    }

    // Prioritize rubrics covering multiple searched terms, concise paths, and exact leaf endings
    let rank = matchedGroups * 2500 + (1000 - t[4].length) + endsWithBoost;
    if (opts.remedyId && opts.remedyId > 0) {
      const flat = eng.rrMap.get(t[0]) || [];
      for (let i = 0; i < flat.length; i += 2) {
        if (flat[i] === opts.remedyId) {
          rank += flat[i + 1] * 400;
          break;
        }
      }
    }

    results.push({ tuple: t, score: rank });
  }

  results.sort((a, b) => b.score - a.score || a.tuple[4].localeCompare(b.tuple[4]));

  return {
    totalMatches: results.length,
    items: results
      .slice(0, limit)
      .map((r) => hydrateRubricNode(eng, r.tuple, 120, minGrade)),
  };
}

export function searchMateriaMedica(q: string, limit = 40): MmSearchHit[] {
  const eng = loadEngine();
  const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const hits: MmSearchHit[] = [];
  for (const row of eng.mmSearchList) {
    let ok = true;
    for (const tk of tokens) {
      if (!row.lowerText.includes(tk)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    const firstPos = row.content.toLowerCase().indexOf(tokens[0]);
    const start = firstPos > 45 ? firstPos - 45 : 0;
    const snippet =
      (start > 0 ? "..." : "") +
      row.content.slice(start, start + 220).trim() +
      (start + 220 < row.content.length ? "..." : "");

    hits.push({
      remedyId: row.remedyId,
      abbrev: row.abbrev,
      remedyName: row.remedyName,
      chapterHeading: row.chapterHeading,
      sectionHeading: row.sectionHeading,
      snippet,
    });
    if (hits.length >= limit) break;
  }

  return hits;
}

export function getRemedyProfile(opts: { remedyId?: number; abbrev?: string }) {
  const eng = loadEngine();
  let remedy: RepertoryRemedy | undefined;
  if (opts.remedyId && opts.remedyId > 0) {
    remedy = eng.remedyById.get(opts.remedyId);
  } else if (opts.abbrev) {
    remedy = eng.remedyByAbbrev.get(opts.abbrev.trim().toLowerCase());
  }
  if (!remedy) return null;

  const boericke = eng.mmByRemedyId.get(remedy.id) || null;

  // Extract authentic Grade-3 Keynote Rubrics for this remedy across Mind/Generalities/Clinicals
  const keynotes: Array<{
    rubricId: number;
    chapterId: number;
    fullpath: string;
    grade: 3 | 2;
  }> = [];

  for (const t of eng.rubricSearchList) {
    const flat = eng.rrMap.get(t.tuple[0]);
    if (!flat) continue;
    for (let i = 0; i < flat.length; i += 2) {
      if (flat[i] === remedy.id && flat[i + 1] === 3) {
        keynotes.push({
          rubricId: t.tuple[0],
          chapterId: t.tuple[3],
          fullpath: t.tuple[4],
          grade: 3,
        });
        break;
      }
    }
    if (keynotes.length >= 60) break;
  }

  return {
    remedy,
    boericke,
    keynoteRubrics: keynotes,
  };
}

export function analyzeClipboard(opts: {
  items: Array<{ rubricId: number; weight: number; eliminating?: boolean }>;
  strategy: RepertoryAnalysisStrategy;
  minCovered?: number;
  limit?: number;
}): {
  totalCandidates: number;
  results: AnalyzedRemedyColumn[];
} {
  const eng = loadEngine();
  const limit = Math.min(120, Math.max(10, opts.limit || 45));
  const activeItems = opts.items.filter((it) => eng.rubricById.has(it.rubricId));
  if (activeItems.length === 0) {
    return { totalCandidates: 0, results: [] };
  }

  const eliminatingIds = activeItems
    .filter((it) => it.eliminating)
    .map((it) => it.rubricId);

  // Build lookup per rubricId -> Map<remedyId, grade>
  const accum = new Map<
    number,
    {
      coveredCount: number;
      totalScore: number;
      g3: number;
      g2: number;
      g1: number;
      gradesByRubric: Record<number, 1 | 2 | 3>;
    }
  >();

  for (const item of activeItems) {
    const flat = eng.rrMap.get(item.rubricId) || [];
    const rubricWeight = Math.min(4, Math.max(1, item.weight || 1));
    for (let i = 0; i < flat.length; i += 2) {
      const remId = flat[i];
      const grade = flat[i + 1] as 1 | 2 | 3;
      let rec = accum.get(remId);
      if (!rec) {
        rec = {
          coveredCount: 0,
          totalScore: 0,
          g3: 0,
          g2: 0,
          g1: 0,
          gradesByRubric: {},
        };
        accum.set(remId, rec);
      }
      if (!rec.gradesByRubric[item.rubricId]) {
        rec.coveredCount += 1;
        rec.gradesByRubric[item.rubricId] = grade;
        rec.totalScore += grade * rubricWeight;
        if (grade === 3) rec.g3 += 1;
        else if (grade === 2) rec.g2 += 1;
        else rec.g1 += 1;
      }
    }
  }

  const minCovered = Math.max(1, opts.minCovered || 1);
  const rows: AnalyzedRemedyColumn[] = [];

  for (const [remId, rec] of accum.entries()) {
    if (rec.coveredCount < minCovered) continue;

    // Enforce eliminating symptoms (must cover all eliminating rubrics)
    let passesEliminating = true;
    for (const elimId of eliminatingIds) {
      if (!rec.gradesByRubric[elimId]) {
        passesEliminating = false;
        break;
      }
    }
    if (!passesEliminating) continue;

    const rem = eng.remedyById.get(remId);
    if (!rem) continue;

    const divisor = Math.sqrt(Math.max(12, rem.totalRubrics));
    const smallRemedyScore = Number(((rec.totalScore * rec.coveredCount) / divisor).toFixed(2));

    rows.push({
      remedyId: remId,
      abbrev: rem.abbrev,
      name: rem.name,
      alt: rem.alt,
      coveredCount: rec.coveredCount,
      totalScore: rec.totalScore,
      smallRemedyScore,
      grade3Count: rec.g3,
      grade2Count: rec.g2,
      grade1Count: rec.g1,
      totalCatalogRubrics: rem.totalRubrics,
      hasBoerickeMm: rem.hasBoerickeMm,
      gradesByRubric: rec.gradesByRubric,
    });
  }

  rows.sort((a, b) => {
    if (opts.strategy === "intensity") {
      return (
        b.totalScore - a.totalScore ||
        b.coveredCount - a.coveredCount ||
        b.grade3Count - a.grade3Count
      );
    }
    if (opts.strategy === "smallRemedies") {
      return (
        b.smallRemedyScore - a.smallRemedyScore ||
        b.coveredCount - a.coveredCount ||
        b.totalScore - a.totalScore
      );
    }
    if (opts.strategy === "prominence") {
      return (
        b.grade3Count - a.grade3Count ||
        b.coveredCount - a.coveredCount ||
        b.totalScore - a.totalScore
      );
    }
    // Default RadarOpus "totality": Symptoms covered first, then intensity
    return (
      b.coveredCount - a.coveredCount ||
      b.totalScore - a.totalScore ||
      b.grade3Count - a.grade3Count
    );
  });

  return {
    totalCandidates: rows.length,
    results: rows.slice(0, limit),
  };
}

export function getRepertoryLexiconSeeds() {
  const eng = loadEngine();
  return {
    remedies: eng.remedies,
    rubricSearchList: eng.rubricSearchList,
    mmSearchList: eng.mmSearchList,
  };
}
