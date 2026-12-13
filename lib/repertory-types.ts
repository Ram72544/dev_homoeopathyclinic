export type RemedyKingdom =
  | "Plant"
  | "Mineral"
  | "Animal"
  | "Nosode"
  | "Sarcode"
  | "Fungi"
  | "Imponderabilia";

export type RemedyThermal = "Chilly" | "Hot" | "Ambithermal";

export type RemedyMiasm = "Psora" | "Sycosis" | "Syphilis" | "Tubercular";

export interface PeriodicMetadata {
  series_row: number | null;
  group_column: number | null;
  element_symbols: string[];
  chemical_class: string | null;
}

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
  hasClinicalProfile: boolean;
  kingdom?: RemedyKingdom | null;
  subkingdom?: string | null;
  family?: string | null;
  botanicalFamilyApg4?: string | null;
  zoologicalFamily?: string | null;
  periodicMetadata?: PeriodicMetadata | null;
  thermal?: RemedyThermal | null;
  miasms?: RemedyMiasm[];
}

export interface RubricRemedyEntry {
  remedyId: number;
  abbrev: string;
  name: string;
  grade: 1 | 2 | 3 | 4;
}

export interface RubricCrossReference {
  label: string;
  targetRubricId: number;
  targetChapterId: number;
  targetPath: string;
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
  crossRef?: RubricCrossReference | null;
}

export interface ClinicalSection {
  group: string;
  heading: string;
  content: string;
}

export interface MmSearchHit {
  remedyId: number;
  abbrev: string;
  remedyName: string;
  sectionHeading: string;
  snippet: string;
  kingdom?: RemedyKingdom | null;
  family?: string | null;
  thermal?: RemedyThermal | null;
}

export interface PhilosophySearchHit {
  id: string;
  category: string;
  title: string;
  snippet: string;
  content: string;
}

export interface RelatedRemedyRef {
  remedyId: number;
  abbrev: string;
  name: string;
}

export interface RemedyRelationshipGraph {
  complementary: RelatedRemedyRef[];
  antidotes: RelatedRemedyRef[];
  inimical: RelatedRemedyRef[];
  followsWell: RelatedRemedyRef[];
  compare: RelatedRemedyRef[];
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
  hasClinicalProfile: boolean;
  kingdom?: RemedyKingdom | null;
  subkingdom?: string | null;
  family?: string | null;
  botanicalFamilyApg4?: string | null;
  zoologicalFamily?: string | null;
  periodicMetadata?: PeriodicMetadata | null;
  thermal?: RemedyThermal | null;
  miasms?: RemedyMiasm[];
  /** Map from rubricId -> unweighted grade (1..4) */
  gradesByRubric: Record<number, 1 | 2 | 3 | 4>;
}

export interface PolarityPairSuggestion {
  sourceRubricId: number;
  sourcePath: string;
  oppositeRubricId: number;
  oppositePath: string;
  remedyCount: number;
}

export interface DifferentialRemedyEntry {
  remedy: RepertoryRemedy;
  uniqueClipboardRubrics: string[];
  sharedClipboardRubrics: string[];
  uniqueGrade3Keynotes: Array<{ rubricId: number; chapterId: number; fullpath: string }>;
  clinicalSummary: string;
}

export interface RepertoryStats {
  systemName: string;
  chapterCount: number;
  rubricCount: number;
  remedyLinkCount: number;
  remedyCount: number;
  activeRemedyCount: number;
  clinicalProfileCount: number;
  therapeuticGuideCount: number;
  synonymRuleCount: number;
  classifiedRemedyCount: number;
}
