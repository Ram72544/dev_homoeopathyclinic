import fs from "fs";
import path from "path";
import zlib from "zlib";
import type {
  AnalyzedRemedyColumn,
  ClinicalSection,
  DifferentialRemedyEntry,
  MmSearchHit,
  PeriodicMetadata,
  PhilosophySearchHit,
  PolarityPairSuggestion,
  RelatedRemedyRef,
  RemedyKingdom,
  RemedyMiasm,
  RemedyRelationshipGraph,
  RemedyThermal,
  RepertoryAnalysisStrategy,
  RepertoryChapter,
  RepertoryRemedy,
  RepertoryRubricNode,
  RepertoryStats,
  RubricCrossReference,
  RubricRemedyEntry,
} from "./repertory-types";
import { getVitalisRuntimeDataDir, VITALIS_RUNTIME_FILES } from "./data-paths";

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
  chapters: Array<{ id: number; name: string }>;
  remedies: Array<{ id: number; abbrev: string; name: string; alt: string }>;
  remedyRubricTotals?: Record<string, number>;
  rubrics: RawRubricTuple[];
  rr: Record<string, number[]>;
}

interface RawSectionedChapter {
  remedyId: number;
  heading: string;
  sections: Array<{ heading: string; content: string }>;
}

interface RawTaxonomyJson {
  entries: Record<
    string,
    {
      kingdom: RemedyKingdom | null;
      subkingdom?: string | null;
      family: string | null;
      botanicalFamilyApg4?: string | null;
      zoologicalFamily?: string | null;
      periodicMetadata?: PeriodicMetadata | null;
      thermal?: RemedyThermal | null;
      miasms?: RemedyMiasm[];
    }
  >;
}

interface RawSynonymsJson {
  tokenSynonyms: Record<string, string[]>;
}

interface RawPhilosophyJson {
  entries: Array<{
    id: string;
    book: string;
    title: string;
    content: string;
  }>;
}

interface RawRelationsJson {
  entries: Record<
    string,
    {
      complementary: number[];
      antidotes: number[];
      inimical: number[];
      followsWell: number[];
      compare: number[];
    }
  >;
}

interface RawCrossRefsJson {
  entries: Record<
    string,
    {
      label: string;
      targetRubricId: number;
      targetChapterId: number;
      targetPath: string;
    }
  >;
}

interface UnifiedIndex {
  chapters: RepertoryChapter[];
  rubricById: Map<number, RawRubricTuple>;
  childrenByMother: Map<number, RawRubricTuple[]>;
  rootsByChapter: Map<number, RawRubricTuple[]>;
  rubricSearchList: Array<{
    tuple: RawRubricTuple;
    lowerPath: string;
  }>;
  rrMap: Map<number, number[]>;
  totalLinks: number;
}

interface RepCoreStore {
  stats: RepertoryStats;
  unifiedIndex: UnifiedIndex;
  clinicalSynonyms: Record<string, string[]>;
  crossRefMap: Map<number, RubricCrossReference>;
  remedies: RepertoryRemedy[];
  kingdoms: RemedyKingdom[];
  families: string[];
  remedyById: Map<number, RepertoryRemedy>;
  remedyByAbbrev: Map<string, RepertoryRemedy>;
  relationsByRemedyId: Map<number, RemedyRelationshipGraph>;
}

interface MmStore {
  clinicalSectionsByRemedyId: Map<number, ClinicalSection[]>;
  mmSearchList: Array<{
    remedyId: number;
    abbrev: string;
    remedyName: string;
    lowerAbbrev: string;
    lowerAbbrevBare: string;
    lowerName: string;
    lowerAlt: string;
    totalRubrics: number;
    group: string;
    sectionHeading: string;
    lowerHeading: string;
    content: string;
    lowerContent: string;
    lowerText: string;
    kingdom: RemedyKingdom | null;
    family: string | null;
    thermal: RemedyThermal | null;
  }>;
}

interface PhilStore {
  philosophyList: Array<{
    id: string;
    category: string;
    title: string;
    content: string;
    lowerTitle: string;
    lowerText: string;
  }>;
}

const globalForRep = globalThis as typeof globalThis & {
  __vitalisRepCore?: RepCoreStore;
  __vitalisMmStore?: MmStore;
  __vitalisPhilStore?: PhilStore;
};

const CLINICAL_CATEGORY_LABELS: Record<string, string> = {
  organon: "Foundational Principle",
  "kent-philosophy": "Clinical Methodology",
  "repertory-methodology": "Repertory Methodology",
  "bowel-nosodes": "Clinical Nosodes",
  "nash-index": "Therapeutic Key",
  "clarke-prescriber": "Clinical Prescriber",
};

const FALLBACK_TOKEN_SYNONYMS: Record<string, string[]> = {
  headache: ["head, pain", "headache"],
  headaches: ["head, pain", "headache"],
  backache: ["back, pain", "backache"],
  toothache: ["teeth, pain", "odontalgia", "toothache"],
  earache: ["ear, pain", "otalgia", "earache"],
  stomachache: ["stomach, pain", "gastralgia"],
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

function readGzipJson<T>(filePath: string): T {
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString("utf8")) as T;
}

function pathMatchesToken(
  lowerPath: string,
  token: string,
  synMap: Record<string, string[]>
): boolean {
  if (lowerPath.includes(token)) return true;
  const alts = synMap[token];
  if (!alts) return false;
  return alts.some((alt) =>
    alt
      .split(",")
      .map((p) => p.trim().toLowerCase())
      .every((part) => lowerPath.includes(part))
  );
}

function groupMatchesPath(
  lowerPath: string,
  grp: { raw: string; includeTokens: string[]; excludeTokens: string[] },
  synMap: Record<string, string[]>
): boolean {
  for (const exc of grp.excludeTokens) {
    if (pathMatchesToken(lowerPath, exc, synMap)) return false;
  }
  const directOk = grp.includeTokens.every((inc) =>
    pathMatchesToken(lowerPath, inc, synMap)
  );
  if (directOk) return true;
  const phraseAlts = synMap[grp.raw];
  if (!phraseAlts) return false;
  return phraseAlts.some((alt) =>
    alt
      .split(",")
      .map((p) => p.trim().toLowerCase())
      .every((part) => lowerPath.includes(part))
  );
}

function buildUnifiedIndex(raw: RawRepertoryJson): {
  index: UnifiedIndex;
  byPathLookup: Map<string, RawRubricTuple>;
} {
  const rubricById = new Map<number, RawRubricTuple>();
  const childrenByMother = new Map<number, RawRubricTuple[]>();
  const rootsByChapter = new Map<number, RawRubricTuple[]>();
  const chapterCounts = new Map<number, number>();
  const rubricSearchList: UnifiedIndex["rubricSearchList"] = [];
  const byPathLookup = new Map<string, RawRubricTuple>();
  const chapNameById = new Map<number, string>(
    raw.chapters.map((c) => [c.id, c.name.toLowerCase()])
  );

  for (const t of raw.rubrics) {
    const [rId, motherId, , chapterId, fullpath] = t;
    rubricById.set(rId, t);
    chapterCounts.set(chapterId, (chapterCounts.get(chapterId) || 0) + 1);
    const chLower = chapNameById.get(chapterId) || "";
    const fpLower = fullpath.toLowerCase();
    const searchable = fpLower.startsWith(chLower) ? fpLower : `${chLower}, ${fpLower}`;
    rubricSearchList.push({ tuple: t, lowerPath: searchable });
    byPathLookup.set(searchable, t);
    byPathLookup.set(fpLower, t);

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

  const rrMap = new Map<number, number[]>();
  let totalLinks = 0;
  for (const [k, arr] of Object.entries(raw.rr)) {
    rrMap.set(Number(k), arr);
    totalLinks += arr.length / 2;
  }

  const chapters: RepertoryChapter[] = raw.chapters.map((c) => ({
    id: c.id,
    name: c.name,
    rubricCount: chapterCounts.get(c.id) || 0,
  }));

  return {
    index: {
      chapters,
      rubricById,
      childrenByMother,
      rootsByChapter,
      rubricSearchList,
      rrMap,
      totalLinks,
    },
    byPathLookup,
  };
}

function loadRepCore(): RepCoreStore {
  if (globalForRep.__vitalisRepCore) {
    return globalForRep.__vitalisRepCore;
  }

  const dataDir = getVitalisRuntimeDataDir();
  const unifiedRaw = readGzipJson<RawRepertoryJson>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.unifiedRep)
  );
  const taxRaw = readGzipJson<RawTaxonomyJson>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.remedyTaxonomy)
  );
  const synRaw = readGzipJson<RawSynonymsJson>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.clinicalSynonyms)
  );
  const relRaw = readGzipJson<RawRelationsJson>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.remedyRelations)
  );
  const xrefRaw = readGzipJson<RawCrossRefsJson>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.repertoryCrossrefs)
  );

  // Read lightweight counts/flags if lexicon-seeds.json.gz exists, avoiding 8.2 MB MM/Philosophy decompression on init
  let clinicalProfileIds = new Set<number>();
  let therapeuticGuideCount = 0;
  const seedsPath = path.join(dataDir, VITALIS_RUNTIME_FILES.lexiconSeeds);
  if (fs.existsSync(seedsPath)) {
    const seedsMeta = readGzipJson<{
      clinicalProfileRemedyIds?: number[];
      therapeuticGuideCount?: number;
    }>(seedsPath);
    if (Array.isArray(seedsMeta.clinicalProfileRemedyIds)) {
      clinicalProfileIds = new Set(seedsMeta.clinicalProfileRemedyIds);
    }
    if (typeof seedsMeta.therapeuticGuideCount === "number") {
      therapeuticGuideCount = seedsMeta.therapeuticGuideCount;
    }
  }

  const { index: unifiedIndex, byPathLookup } = buildUnifiedIndex(unifiedRaw);

  // Re-anchor any cross-reference strictly inside unifiedIndex (no external IDs or source names)
  const crossRefMap = new Map<number, RubricCrossReference>();
  for (const [k, v] of Object.entries(xrefRaw.entries || {})) {
    const srcId = Number(k);
    if (!unifiedIndex.rubricById.has(srcId)) continue;
    const directHit = unifiedIndex.rubricById.get(v.targetRubricId);
    const cleanTarget = v.targetPath.toLowerCase();
    const leafTarget = cleanTarget.split(",").pop()?.trim() || cleanTarget;
    const hit = directHit || byPathLookup.get(cleanTarget) || byPathLookup.get(leafTarget);
    if (hit) {
      crossRefMap.set(srcId, {
        label: v.label,
        targetRubricId: hit[0],
        targetChapterId: hit[3],
        targetPath: hit[4],
      });
    }
  }

  const kingdomSet = new Set<RemedyKingdom>();
  const familySet = new Set<string>();
  let classifiedCount = 0;

  const remedies: RepertoryRemedy[] = unifiedRaw.remedies.map((r) => {
    const tax = taxRaw.entries[String(r.id)];
    if (tax?.kingdom) {
      classifiedCount++;
      kingdomSet.add(tax.kingdom);
      if (tax.family) familySet.add(tax.family);
    }
    return {
      id: r.id,
      abbrev: r.abbrev,
      name: r.name,
      alt: cleanAltNames(r.alt),
      totalRubrics: unifiedRaw.remedyRubricTotals?.[String(r.id)] || 0,
      hasClinicalProfile: clinicalProfileIds.has(r.id),
      kingdom: tax?.kingdom ?? null,
      subkingdom: tax?.subkingdom ?? null,
      family: tax?.family ?? null,
      botanicalFamilyApg4: tax?.botanicalFamilyApg4 ?? null,
      zoologicalFamily: tax?.zoologicalFamily ?? null,
      periodicMetadata: tax?.periodicMetadata ?? null,
      thermal: tax?.thermal ?? null,
      miasms: tax?.miasms || [],
    };
  });

  const remedyById = new Map<number, RepertoryRemedy>();
  const remedyByAbbrev = new Map<string, RepertoryRemedy>();
  for (const r of remedies) {
    remedyById.set(r.id, r);
    remedyByAbbrev.set(r.abbrev.toLowerCase(), r);
  }

  const relationsByRemedyId = new Map<number, RemedyRelationshipGraph>();
  const toRefs = (ids: number[]): RelatedRemedyRef[] =>
    ids
      .map((id) => remedyById.get(id))
      .filter((r): r is RepertoryRemedy => Boolean(r))
      .map((r) => ({ remedyId: r.id, abbrev: r.abbrev, name: r.name }));

  for (const [k, raw] of Object.entries(relRaw.entries || {})) {
    relationsByRemedyId.set(Number(k), {
      complementary: toRefs(raw.complementary),
      antidotes: toRefs(raw.antidotes),
      inimical: toRefs(raw.inimical),
      followsWell: toRefs(raw.followsWell),
      compare: toRefs(raw.compare),
    });
  }

  const clinicalSynonyms = {
    ...FALLBACK_TOKEN_SYNONYMS,
    ...(synRaw.tokenSynonyms || {}),
  };

  const activeRemedyCount = remedies.filter((r) => r.totalRubrics > 0).length;

  const core: RepCoreStore = {
    stats: {
      systemName: "Vitalis Repertory",
      chapterCount: unifiedIndex.chapters.length,
      rubricCount: unifiedRaw.rubrics.length,
      remedyLinkCount: unifiedIndex.totalLinks,
      remedyCount: remedies.length,
      activeRemedyCount,
      clinicalProfileCount: clinicalProfileIds.size,
      therapeuticGuideCount,
      synonymRuleCount: Object.keys(clinicalSynonyms).length,
      classifiedRemedyCount: classifiedCount,
    },
    unifiedIndex,
    clinicalSynonyms,
    crossRefMap,
    remedies,
    kingdoms: Array.from(kingdomSet).sort(),
    families: Array.from(familySet).sort(),
    remedyById,
    remedyByAbbrev,
    relationsByRemedyId,
  };

  globalForRep.__vitalisRepCore = core;
  return core;
}

function loadMmStore(): MmStore {
  if (globalForRep.__vitalisMmStore) {
    return globalForRep.__vitalisMmStore;
  }

  const core = loadRepCore();
  const dataDir = getVitalisRuntimeDataDir();
  const boerickeMmRaw = readGzipJson<{ chapters: RawSectionedChapter[] }>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.boerickeMm)
  );
  const studyRaw = readGzipJson<{
    allen: RawSectionedChapter[];
    kent: RawSectionedChapter[];
    nash: RawSectionedChapter[];
  }>(path.join(dataDir, VITALIS_RUNTIME_FILES.studyMm));
  const classicalRaw = readGzipJson<{
    hahnemann: RawSectionedChapter[];
    boger: RawSectionedChapter[];
    clarke: RawSectionedChapter[];
    hering: RawSectionedChapter[];
    farrington: RawSectionedChapter[];
  }>(path.join(dataDir, VITALIS_RUNTIME_FILES.classicalMm));

  // Merge all clinical materia medica collections into one clean Vitalis Clinical Profile per remedy
  const clinicalSectionsByRemedyId = new Map<number, ClinicalSection[]>();
  const mmCollections: Array<{ groupLabel: string; list: RawSectionedChapter[] }> = [
    { groupLabel: "Core Clinical Profile", list: boerickeMmRaw.chapters || [] },
    { groupLabel: "Guiding Keynotes", list: studyRaw.allen || [] },
    { groupLabel: "Region & Modalities", list: classicalRaw.boger || [] },
    { groupLabel: "Clinical Dictionary", list: classicalRaw.clarke || [] },
    { groupLabel: "Condensed Pathogenesis", list: classicalRaw.hering || [] },
    { groupLabel: "Constitutional Study", list: studyRaw.kent || [] },
    { groupLabel: "Therapeutic Leaders", list: studyRaw.nash || [] },
    { groupLabel: "Pure Provings Schema", list: classicalRaw.hahnemann || [] },
    { groupLabel: "Clinical Comparative Notes", list: classicalRaw.farrington || [] },
  ];

  for (const col of mmCollections) {
    for (const ch of col.list) {
      if (!ch.remedyId || ch.remedyId <= 0) continue;
      const arr = clinicalSectionsByRemedyId.get(ch.remedyId) || [];
      for (const sec of ch.sections || []) {
        if (!sec.content) continue;
        arr.push({
          group: col.groupLabel,
          heading: sec.heading || col.groupLabel,
          content: sec.content,
        });
      }
      clinicalSectionsByRemedyId.set(ch.remedyId, arr);
    }
  }

  const mmSearchList: MmStore["mmSearchList"] = [];
  for (const [remId, sections] of clinicalSectionsByRemedyId.entries()) {
    const rem = core.remedyById.get(remId);
    if (!rem) continue;
    rem.hasClinicalProfile = true;
    const lowerAbbrev = rem.abbrev.toLowerCase();
    const lowerAbbrevBare = lowerAbbrev.replace(/\.$/, "");
    const lowerName = rem.name.toLowerCase();
    const lowerAlt = (rem.alt || "").toLowerCase();
    for (const sec of sections) {
      const sectionHeading = sec.heading || sec.group;
      const lowerHeading = sectionHeading.toLowerCase();
      const lowerContent = sec.content.toLowerCase();
      const combined = `${lowerAbbrev} ${lowerName} ${lowerAlt} ${rem.kingdom || ""} ${rem.subkingdom || ""} ${rem.family || ""} ${rem.thermal || ""} ${(rem.miasms || []).join(" ")} ${lowerHeading} ${lowerContent}`.toLowerCase();
      mmSearchList.push({
        remedyId: rem.id,
        abbrev: rem.abbrev,
        remedyName: rem.name,
        lowerAbbrev,
        lowerAbbrevBare,
        lowerName,
        lowerAlt,
        totalRubrics: rem.totalRubrics || 0,
        group: sec.group,
        sectionHeading,
        lowerHeading,
        content: sec.content,
        lowerContent,
        lowerText: combined,
        kingdom: rem.kingdom ?? null,
        family: rem.family ?? null,
        thermal: rem.thermal ?? null,
      });
    }
  }

  core.stats.clinicalProfileCount = clinicalSectionsByRemedyId.size;
  const store: MmStore = { clinicalSectionsByRemedyId, mmSearchList };
  globalForRep.__vitalisMmStore = store;
  return store;
}

function loadPhilStore(): PhilStore {
  if (globalForRep.__vitalisPhilStore) {
    return globalForRep.__vitalisPhilStore;
  }

  const dataDir = getVitalisRuntimeDataDir();
  const philRaw = readGzipJson<RawPhilosophyJson>(
    path.join(dataDir, VITALIS_RUNTIME_FILES.philosophyCorpus)
  );

  const seenPhilIds = new Map<string, number>();
  const philosophyList = (philRaw.entries || []).map((e) => {
    const count = seenPhilIds.get(e.id) || 0;
    seenPhilIds.set(e.id, count + 1);
    const uniqueId = count === 0 ? e.id : `${e.id}-${count + 1}`;
    const cleanTitle = e.title
      .replace(/^Clarke's Prescriber\s*•\s*/i, "Clinical Index • ")
      .replace(/^Kent Philosophy\s*•\s*/i, "Methodology • ")
      .replace(/^Organon\s*/i, "Principle ")
      .trim();
    const cleanLowerTitle = cleanTitle.toLowerCase().replace(/["'“”‘’]/g, "");
    return {
      id: uniqueId,
      category: CLINICAL_CATEGORY_LABELS[e.book] || "Clinical Index",
      title: cleanTitle,
      content: e.content,
      lowerTitle: cleanLowerTitle,
      lowerText: `${cleanLowerTitle} ${e.content.toLowerCase().replace(/["'“”‘’]/g, "")}`,
    };
  });

  const store: PhilStore = { philosophyList };
  globalForRep.__vitalisPhilStore = store;
  return store;
}

function hydrateRubricNode(
  eng: RepCoreStore,
  tuple: RawRubricTuple,
  remedyLimit = 220,
  minGrade: 1 | 2 | 3 = 1
): RepertoryRubricNode {
  const [id, motherId, isMother, chapterId, fullpath, leafPath, childCount] = tuple;
  const flat = eng.unifiedIndex.rrMap.get(id) || [];
  const remedies: RubricRemedyEntry[] = [];

  for (let i = 0; i < flat.length; i += 2) {
    const remId = flat[i];
    const grade = flat[i + 1] as 1 | 2 | 3 | 4;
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

  remedies.sort(
    (a, b) => b.grade - a.grade || a.abbrev.localeCompare(b.abbrev)
  );

  return {
    id,
    motherId,
    isMother: isMother === 1 || childCount > 0,
    chapterId,
    fullpath,
    path: leafPath,
    childCount,
    remedyCount: remedies.length,
    remedies: remedies.slice(0, remedyLimit),
    crossRef: eng.crossRefMap.get(id) || null,
  };
}

export function getRepertoryInitData() {
  const eng = loadRepCore();
  const mindChapter =
    eng.unifiedIndex.chapters.find((c) => c.name.toLowerCase() === "mind") ||
    eng.unifiedIndex.chapters[0];
  const initialRoots = (eng.unifiedIndex.rootsByChapter.get(mindChapter.id) || [])
    .slice(0, 80)
    .map((t) => hydrateRubricNode(eng, t, 80));

  return {
    stats: eng.stats,
    chapters: eng.unifiedIndex.chapters,
    kingdoms: eng.kingdoms,
    families: eng.families,
    remedies: eng.remedies.filter((r) => r.totalRubrics > 0 || r.hasClinicalProfile),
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
  const eng = loadRepCore();
  const offset = Math.max(0, opts.offset || 0);
  const limit = Math.min(200, Math.max(1, opts.limit || 100));

  let sourceList: RawRubricTuple[] = [];
  if (opts.motherId && opts.motherId > 0) {
    sourceList = eng.unifiedIndex.childrenByMother.get(opts.motherId) || [];
  } else if (opts.chapterId && opts.chapterId > 0) {
    sourceList = eng.unifiedIndex.rootsByChapter.get(opts.chapterId) || [];
  }

  const slice = sourceList.slice(offset, offset + limit);
  const ancestorTrail: Array<{ id: number; path: string }> = [];
  if (opts.motherId && opts.motherId > 0) {
    let cur: RawRubricTuple | undefined = eng.unifiedIndex.rubricById.get(opts.motherId);
    let safety = 0;
    while (cur && cur[1] > 0 && safety < 12) {
      ancestorTrail.unshift({ id: cur[0], path: cur[5] || cur[4] });
      cur = eng.unifiedIndex.rubricById.get(cur[1]);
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
  const eng = loadRepCore();
  const limit = Math.min(160, Math.max(1, opts.limit || 80));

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

  for (const entry of eng.unifiedIndex.rubricSearchList) {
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
        if (groupMatchesPath(entry.lowerPath, grp, eng.clinicalSynonyms)) {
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
      const flat = eng.unifiedIndex.rrMap.get(t[0]);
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
      const flat = eng.unifiedIndex.rrMap.get(t[0]);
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

    let rank = matchedGroups * 2500 + (1000 - t[4].length) + endsWithBoost;
    if (opts.remedyId && opts.remedyId > 0) {
      const flat = eng.unifiedIndex.rrMap.get(t[0]) || [];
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

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count++;
    pos += needle.length;
  }
  return count;
}

export function searchMateriaMedica(q: string, limit = 40): MmSearchHit[] {
  const mmStore = loadMmStore();
  const cleanQ = q.trim().toLowerCase();
  const cleanQBare = cleanQ.replace(/\.$/, "");
  const tokens = cleanQ.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const tokenBoundaryRes = tokens.map(
    (tk) => new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(tk)}(?:$|[^a-z0-9])`, "i")
  );
  const fullQueryBoundaryRe = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegExp(cleanQBare)}(?:$|[^a-z0-9])`,
    "i"
  );

  const scored: Array<{ row: MmStore["mmSearchList"][number]; score: number }> = [];

  for (const row of mmStore.mmSearchList) {
    let ok = true;
    for (const tk of tokens) {
      if (!row.lowerText.includes(tk)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    let score = 0;
    const nameAndAlt = `${row.lowerName} ${row.lowerAlt}`;
    const prominenceBoost = Math.min(5000, Math.round(row.totalRubrics / 5));

    // Tier 1: Exact remedy abbreviation or exact remedy name match
    if (
      row.lowerAbbrev === cleanQ ||
      row.lowerAbbrevBare === cleanQBare ||
      row.lowerName === cleanQ
    ) {
      score = 100_000 + prominenceBoost;
    } else if (
      // Tier 2: Prefix match on remedy name or abbreviation
      row.lowerName.startsWith(cleanQ) ||
      row.lowerAbbrevBare.startsWith(cleanQBare)
    ) {
      const primaryWordBoost =
        row.lowerName.startsWith(cleanQ + " ") && !row.lowerAbbrevBare.includes("-")
          ? 10_000
          : 0;
      score = 50_000 + primaryWordBoost + prominenceBoost;
    } else if (
      // Tier 3: Word-boundary match in remedy name / synonyms / common names
      tokens.every((tk, idx) => tokenBoundaryRes[idx].test(nameAndAlt))
    ) {
      const phraseBoost = fullQueryBoundaryRe.test(nameAndAlt) ? 5_000 : 0;
      score = 20_000 + phraseBoost + Math.round(prominenceBoost * 0.4);
    } else if (tokens.every((tk) => nameAndAlt.includes(tk))) {
      score = 12_000 + Math.round(prominenceBoost * 0.2);
    } else {
      // Tier 4: Body-text clinical matches ranked by term frequency / match density
      let termHits = 0;
      let headingHits = 0;
      for (const tk of tokens) {
        termHits += countOccurrences(row.lowerContent, tk);
        headingHits += countOccurrences(row.lowerHeading, tk);
      }
      const density =
        (termHits * 100) / Math.max(120, Math.min(row.content.length, 4000));
      score = headingHits * 120 + Math.min(80, termHits) * 15 + Math.round(density * 40);
    }

    // Prefer Core Clinical Profile / Overview sections when multiple sections of the same remedy tie
    if (row.group === "Core Clinical Profile") {
      score += 300;
      if (row.lowerHeading.includes("overview") || row.lowerHeading === "core clinical profile") {
        score += 150;
      }
    } else if (row.group === "Guiding Keynotes") {
      score += 200;
    }

    scored.push({ row, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.row.totalRubrics - a.row.totalRubrics ||
      a.row.remedyName.localeCompare(b.row.remedyName)
  );

  return scored.slice(0, limit).map(({ row }) => {
    const firstPos = row.lowerContent.indexOf(tokens[0]);
    const start = firstPos > 45 ? firstPos - 45 : 0;
    const snippet =
      (start > 0 ? "..." : "") +
      row.content.slice(start, start + 220).trim() +
      (start + 220 < row.content.length ? "..." : "");

    return {
      remedyId: row.remedyId,
      abbrev: row.abbrev,
      remedyName: row.remedyName,
      sectionHeading: row.sectionHeading,
      snippet,
      kingdom: row.kingdom,
      family: row.family,
      thermal: row.thermal,
    };
  });
}

export function searchPhilosophy(q: string, limit = 40): PhilosophySearchHit[] {
  const phil = loadPhilStore();
  const cleanQ = q
    .trim()
    .toLowerCase()
    .replace(/["'“”‘’.,:;!?()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const tokens = cleanQ.split(/\s+/).filter(Boolean);
  const scored: Array<{ entry: PhilStore["philosophyList"][number]; score: number }> = [];

  for (const entry of phil.philosophyList) {
    if (tokens.length > 0) {
      let ok = true;
      for (const tk of tokens) {
        if (!entry.lowerText.includes(tk)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
    }

    let score = 0;
    if (tokens.length > 0) {
      if (entry.lowerTitle.includes(cleanQ)) score += 200;
      for (const tk of tokens) {
        if (entry.lowerTitle.includes(tk)) score += 40;
      }
      if (entry.lowerText.includes(cleanQ)) score += 25;
      if (entry.category === "Repertory Methodology") score += 10;
    }
    scored.push({ entry, score });
  }

  if (tokens.length > 0) {
    scored.sort((a, b) => b.score - a.score);
  }

  return scored.slice(0, limit).map(({ entry }) => {
    const idx = tokens.length > 0 ? entry.content.toLowerCase().indexOf(tokens[0]) : 0;
    const start = idx > 45 ? idx - 45 : 0;
    const snippet =
      (start > 0 ? "..." : "") +
      entry.content.slice(start, start + 260).trim() +
      (start + 260 < entry.content.length ? "..." : "");

    return {
      id: entry.id,
      category: entry.category,
      title: entry.title,
      snippet,
      content: entry.content,
    };
  });
}

export function getRemedyProfile(opts: { remedyId?: number; abbrev?: string }) {
  const eng = loadRepCore();
  const mmStore = loadMmStore();
  let remedy: RepertoryRemedy | undefined;
  if (opts.remedyId && opts.remedyId > 0) {
    remedy = eng.remedyById.get(opts.remedyId);
  } else if (opts.abbrev) {
    remedy = eng.remedyByAbbrev.get(opts.abbrev.trim().toLowerCase());
  }
  if (!remedy) return null;

  const clinicalSections = mmStore.clinicalSectionsByRemedyId.get(remedy.id) || [];
  const relations = eng.relationsByRemedyId.get(remedy.id) || null;

  const keynoteRubrics: Array<{
    rubricId: number;
    chapterId: number;
    fullpath: string;
    grade: 3 | 2;
  }> = [];

  for (const t of eng.unifiedIndex.rubricSearchList) {
    const flat = eng.unifiedIndex.rrMap.get(t.tuple[0]);
    if (!flat) continue;
    for (let i = 0; i < flat.length; i += 2) {
      if (flat[i] === remedy.id && flat[i + 1] >= 3) {
        keynoteRubrics.push({
          rubricId: t.tuple[0],
          chapterId: t.tuple[3],
          fullpath: t.tuple[4],
          grade: 3,
        });
        break;
      }
    }
    if (keynoteRubrics.length >= 60) break;
  }

  return {
    remedy,
    clinicalSections,
    relations,
    keynoteRubrics,
  };
}

function findPolarityRubrics(rubricIds: number[]): PolarityPairSuggestion[] {
  const eng = loadRepCore();
  const pairs: Array<[RegExp, string, string]> = [
    [/\bwarmth agg\.|\bwarm\b.*\bagg\./i, "warm", "amel."],
    [/\bwarmth amel\.|\bwarm\b.*\bamel\./i, "warm", "agg."],
    [/\bcold\b.*\bagg\./i, "cold", "amel."],
    [/\bcold\b.*\bamel\./i, "cold", "agg."],
    [/\bmotion\b.*\bagg\./i, "motion", "amel."],
    [/\bmotion\b.*\bamel\./i, "motion", "agg."],
    [/\bright\b/i, "right", "left"],
    [/\bleft\b/i, "left", "right"],
    [/\blying\b.*\bagg\./i, "lying", "amel."],
    [/\blying\b.*\bamel\./i, "lying", "agg."],
  ];

  const out: PolarityPairSuggestion[] = [];
  const seen = new Set<number>();

  for (const rid of rubricIds.slice(0, 12)) {
    const tup = eng.unifiedIndex.rubricById.get(rid);
    if (!tup) continue;
    const full = tup[4];
    for (const [re, fromWord, targetPolarity] of pairs) {
      if (!re.test(full)) continue;
      const chapRubrics = eng.unifiedIndex.rubricSearchList.filter(
        (x) => x.tuple[3] === tup[3] && x.tuple[0] !== rid
      );
      let cand = null;
      if (fromWord === "right" || fromWord === "left") {
        const swapped = full.replace(new RegExp(fromWord, "i"), targetPolarity).toLowerCase();
        cand = chapRubrics.find((x) => x.lowerPath === swapped);
      } else {
        const oppositeClause = targetPolarity;
        cand = chapRubrics.find(
          (x) =>
            x.lowerPath.includes(fromWord) &&
            x.lowerPath.includes(oppositeClause) &&
            Math.abs(x.lowerPath.length - full.length) <= 18
        );
      }
      if (cand && !seen.has(cand.tuple[0])) {
        seen.add(cand.tuple[0]);
        const rr = eng.unifiedIndex.rrMap.get(cand.tuple[0]) || [];
        out.push({
          sourceRubricId: rid,
          sourcePath: full,
          oppositeRubricId: cand.tuple[0],
          oppositePath: cand.tuple[4],
          remedyCount: rr.length / 2,
        });
      }
      break;
    }
  }
  return out;
}

export function compareRemedies(
  remedyIds: number[],
  clipboardRubricIds: number[]
): DifferentialRemedyEntry[] {
  const eng = loadRepCore();
  const mmStore = loadMmStore();
  const targetIds = remedyIds.slice(0, 3);
  const rems = targetIds
    .map((id) => eng.remedyById.get(id))
    .filter((r): r is RepertoryRemedy => Boolean(r));
  if (rems.length < 2) return [];

  const coverage = new Map<number, Set<number>>();
  for (const r of rems) coverage.set(r.id, new Set());
  for (const rubId of clipboardRubricIds) {
    const flat = eng.unifiedIndex.rrMap.get(rubId) || [];
    for (let i = 0; i < flat.length; i += 2) {
      if (coverage.has(flat[i])) {
        coverage.get(flat[i])!.add(rubId);
      }
    }
  }

  return rems.map((rem) => {
    const mine = coverage.get(rem.id)!;
    const uniqueClipboardRubrics: string[] = [];
    const sharedClipboardRubrics: string[] = [];
    for (const rubId of mine) {
      const tup = eng.unifiedIndex.rubricById.get(rubId);
      if (!tup) continue;
      const othersHave = rems.some((o) => o.id !== rem.id && coverage.get(o.id)!.has(rubId));
      if (othersHave) sharedClipboardRubrics.push(tup[4]);
      else uniqueClipboardRubrics.push(tup[4]);
    }

    const uniqueGrade3Keynotes: Array<{ rubricId: number; chapterId: number; fullpath: string }> = [];
    for (const t of eng.unifiedIndex.rubricSearchList) {
      const flat = eng.unifiedIndex.rrMap.get(t.tuple[0]);
      if (!flat) continue;
      let myGrade = 0;
      let otherHasHigh = false;
      for (let i = 0; i < flat.length; i += 2) {
        if (flat[i] === rem.id) myGrade = flat[i + 1];
        else if (targetIds.includes(flat[i]) && flat[i + 1] >= 2) otherHasHigh = true;
      }
      if (myGrade >= 3 && !otherHasHigh) {
        uniqueGrade3Keynotes.push({
          rubricId: t.tuple[0],
          chapterId: t.tuple[3],
          fullpath: t.tuple[4],
        });
      }
      if (uniqueGrade3Keynotes.length >= 12) break;
    }

    const sections = mmStore.clinicalSectionsByRemedyId.get(rem.id) || [];
    const clinicalSummary = sections[0]?.content.slice(0, 320) || "";

    return {
      remedy: rem,
      uniqueClipboardRubrics,
      sharedClipboardRubrics,
      uniqueGrade3Keynotes,
      clinicalSummary,
    };
  });
}

export function analyzeClipboard(opts: {
  items: Array<{ rubricId: number; weight: number; eliminating?: boolean }>;
  strategy: RepertoryAnalysisStrategy;
  minCovered?: number;
  limit?: number;
  kingdom?: RemedyKingdom;
  family?: string;
  periodicRow?: number;
  thermal?: RemedyThermal;
  miasm?: RemedyMiasm;
}): {
  totalCandidates: number;
  availableFamilies: string[];
  results: AnalyzedRemedyColumn[];
  polarities: PolarityPairSuggestion[];
} {
  const eng = loadRepCore();
  const limit = Math.min(120, Math.max(10, opts.limit || 45));
  const activeItems = opts.items.filter((it) => eng.unifiedIndex.rubricById.has(it.rubricId));
  if (activeItems.length === 0) {
    return { totalCandidates: 0, availableFamilies: [], results: [], polarities: [] };
  }

  const eliminatingIds = activeItems
    .filter((it) => it.eliminating)
    .map((it) => it.rubricId);

  const accum = new Map<
    number,
    {
      coveredCount: number;
      totalScore: number;
      g3: number;
      g2: number;
      g1: number;
      gradesByRubric: Record<number, 1 | 2 | 3 | 4>;
    }
  >();

  for (const item of activeItems) {
    const flat = eng.unifiedIndex.rrMap.get(item.rubricId) || [];
    const rubricWeight = Math.min(4, Math.max(1, item.weight || 1));
    for (let i = 0; i < flat.length; i += 2) {
      const remId = flat[i];
      const grade = flat[i + 1] as 1 | 2 | 3 | 4;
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
        if (grade >= 3) rec.g3 += 1;
        else if (grade === 2) rec.g2 += 1;
        else rec.g1 += 1;
      }
    }
  }

  const minCovered = Math.max(1, opts.minCovered || 1);
  const rows: AnalyzedRemedyColumn[] = [];
  const availableFamilySet = new Set<string>();

  for (const [remId, rec] of accum.entries()) {
    if (rec.coveredCount < minCovered) continue;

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

    if (rem.family && (!opts.kingdom || rem.kingdom === opts.kingdom)) {
      availableFamilySet.add(rem.family);
    }

    if (opts.kingdom && rem.kingdom !== opts.kingdom) continue;
    if (opts.family && rem.family !== opts.family) continue;
    if (opts.periodicRow && rem.periodicMetadata?.series_row !== opts.periodicRow) continue;
    if (opts.thermal && rem.thermal !== opts.thermal) continue;
    if (opts.miasm && !(rem.miasms || []).includes(opts.miasm)) continue;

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
      hasClinicalProfile: rem.hasClinicalProfile,
      kingdom: rem.kingdom ?? null,
      subkingdom: rem.subkingdom ?? null,
      family: rem.family ?? null,
      botanicalFamilyApg4: rem.botanicalFamilyApg4 ?? null,
      zoologicalFamily: rem.zoologicalFamily ?? null,
      periodicMetadata: rem.periodicMetadata ?? null,
      thermal: rem.thermal ?? null,
      miasms: rem.miasms || [],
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
    return (
      b.coveredCount - a.coveredCount ||
      b.totalScore - a.totalScore ||
      b.grade3Count - a.grade3Count
    );
  });

  const polarities = findPolarityRubrics(activeItems.map((it) => it.rubricId));

  return {
    totalCandidates: rows.length,
    availableFamilies: Array.from(availableFamilySet).sort(),
    results: rows.slice(0, limit),
    polarities,
  };
}

export function getRepertoryLexiconSeeds() {
  const eng = loadRepCore();
  const mmStore = loadMmStore();
  return {
    remedies: eng.remedies,
    rubricSearchList: eng.unifiedIndex.rubricSearchList,
    mmSearchList: mmStore.mmSearchList,
  };
}
