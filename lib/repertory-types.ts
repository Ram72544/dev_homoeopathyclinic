export interface RepertoryChapter {
  id: number;
  name: string;
  rubricCount: number;
}

export interface RepertoryRemedy {
  id: number;
  abbrev: string;
  name: string;
  alt: string;
  totalRubrics: number;
  hasBoerickeMm: boolean;
}

export interface RubricRemedyEntry {
  remedyId: number;
  abbrev: string;
  name: string;
  grade: 1 | 2 | 3;
}

export interface RepertoryRubricNode {
  id: number;
  motherId: number;
  isMother: boolean;
  chapterId: number;
  fullpath: string;
  path: string;
  childCount: number;
  remedyCount: number;
  remedies: RubricRemedyEntry[];
}

export interface BoerickeMmSection {
  heading: string;
  content: string;
  depth: number;
}

export interface BoerickeMmChapter {
  remedyId: number;
  heading: string;
  sections: BoerickeMmSection[];
}

export interface MmSearchHit {
  remedyId: number;
  abbrev: string;
  remedyName: string;
  chapterHeading: string;
  sectionHeading: string;
  snippet: string;
}

export type RepertoryAnalysisStrategy =
  | "totality"
  | "intensity"
  | "smallRemedies"
  | "prominence";

export interface ClipboardRubricItem {
  rubricId: number;
  fullpath: string;
  chapterId: number;
  weight: 1 | 2 | 3 | 4;
  eliminating?: boolean;
  remedyCount: number;
}

export interface CaseClipboard {
  id: string;
  name: string;
  items: ClipboardRubricItem[];
}

export interface AnalyzedRemedyColumn {
  remedyId: number;
  abbrev: string;
  name: string;
  alt: string;
  coveredCount: number;
  totalScore: number;
  smallRemedyScore: number;
  grade3Count: number;
  grade2Count: number;
  grade1Count: number;
  totalCatalogRubrics: number;
  hasBoerickeMm: boolean;
  /** Map from rubricId -> unweighted grade (1 | 2 | 3) */
  gradesByRubric: Record<number, 1 | 2 | 3>;
}

export interface RepertoryStats {
  source: string;
  mmSource: string;
  chapterCount: number;
  rubricCount: number;
  remedyLinkCount: number;
  remedyCount: number;
  activeRemedyCount: number;
  mmChapterCount: number;
}
