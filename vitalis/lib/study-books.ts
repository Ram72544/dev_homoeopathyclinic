export interface StudyBookMeta {
  id: string;
  title: string;
  shortTitle: string;
  author: string;
  category: string;
  edition: string;
  pages: number;
  sizeLabel: string;
  fileUrl: string;
  description: string;
  isCustom?: boolean;
}

export type HighlightColor = "yellow" | "green" | "blue" | "pink";

export interface TextHighlight {
  id: string;
  page: number;
  color: HighlightColor;
  text: string;
  rects: Array<{ x: number; y: number; w: number; h: number }>; // normalized 0..1 page ratios
  note?: string;
  createdAt: string;
}

export interface InkStudyStroke {
  id: string;
  page: number;
  mode: "highlight" | "pen";
  color: string;
  width: number; // normalized ratio against 1000px reference width
  pts: Array<{ x: number; y: number }>; // normalized 0..1 page coordinates
}

export interface PageStudyNote {
  page: number;
  content: string;
  updatedAt: string;
}

export interface StudyBookState {
  bookId: string;
  lastPage: number;
  bookmarks: number[];
  highlights: TextHighlight[];
  strokes: InkStudyStroke[];
  pageNotes: Record<string, PageStudyNote>;
  updatedAt: string;
}

export const STUDY_BOOKS: StudyBookMeta[] = [
  {
    id: "boericke-mm-rep",
    title: "Boericke's New Manual of Homoeopathic Materia Medica & Repertory",
    shortTitle: "Boericke's Materia Medica & Repertory",
    author: "William Boericke, M.D. & Oscar E. Boericke, M.D.",
    category: "Best Overall Reference",
    edition: "9th Edition (Unified A-Z + Alphabetical Index + Clinical Repertory)",
    pages: 505,
    sizeLabel: "2.6 MB",
    fileUrl: "/books/boericke-materia-medica-repertory.pdf",
    description:
      "Complete 9th-edition Preface, 688 deduplicated remedy profiles, Alphabetical Remedy Index, and continuous chapter-aligned Clinical Repertory.",
  },
  {
    id: "organon-of-medicine",
    title: "Organon of Medicine (5th & 6th Editions)",
    shortTitle: "Organon of Medicine",
    author: "Dr. Samuel Hahnemann (Trans. Wm. Boericke & R.E. Dudgeon)",
    category: "Best Core Philosophy",
    edition: "Aphorisms 1-294 Complete Edition",
    pages: 156,
    sizeLabel: "0.5 MB",
    fileUrl: "/books/organon-of-medicine.pdf",
    description:
      "The foundational laws, vital force doctrine, totality of symptoms, miasms, potency selection, and classical case-taking methodology.",
  },
  {
    id: "allens-keynotes",
    title: "Keynotes and Characteristics of Leading Remedies",
    shortTitle: "Allen's Keynotes",
    author: "H. C. Allen, M.D.",
    category: "Clinical Bedside Guide",
    edition: "10th Rearranged Edition (+ Bowel Nosodes & Repertory)",
    pages: 552,
    sizeLabel: "2.4 MB",
    fileUrl: "/books/allens-keynotes.pdf",
    description:
      "Complete 10th edition organized under clinical organ subheadings with 187 A–Z remedies, 16 extra provings, John Paterson's Bowel Nosodes, and Dr. H. N. Singh's Repertorial Index.",
  },
  {
    id: "nash-leaders",
    title: "Leaders in Homoeopathic Therapeutics",
    shortTitle: "Nash's Leaders",
    author: "E. B. Nash, M.D.",
    category: "Clinical & Practice Guide",
    edition: "4th Edition (Restored Chapter Order & Clean Text)",
    pages: 171,
    sizeLabel: "0.7 MB",
    fileUrl: "/books/nash-leaders-therapeutics.pdf",
    description:
      "Practical remedy groupings, 4th-edition keynote summaries, bedside comparisons across 217 remedies, Index to Remedies, and Therapeutic Index.",
  },
  {
    id: "kent-materia-medica",
    title: "Lectures on Homoeopathic Materia Medica",
    shortTitle: "Kent's Materia Medica",
    author: "James Tyler Kent, M.D.",
    category: "Advanced & Specialized Study",
    edition: "Complete 183-Remedy Lectures",
    pages: 813,
    sizeLabel: "2.3 MB",
    fileUrl: "/books/kent-materia-medica.pdf",
    description:
      "Deep constitutional portraits, psychological rubrics, and profound miasmatic study of polychrest and rare remedies.",
  },
  {
    id: "kent-homoeopathic-philosophy",
    title: "Lectures on Homoeopathic Philosophy",
    shortTitle: "Kent's Philosophy",
    author: "James Tyler Kent, A.M., M.D.",
    category: "Best Core Philosophy",
    edition: "Complete 37 Lectures + Preface",
    pages: 184,
    sizeLabel: "0.5 MB",
    fileUrl: "/books/kent-homoeopathic-philosophy.pdf",
    description:
      "Classic 37-lecture clinical commentary on Hahnemann's Organon — vital force, susceptibility, chronic miasms, potency selection, Kent's observations, prognosis, and the second prescription.",
  },
  {
    id: "kent-repertory",
    title: "Repertory of the Homoeopathic Materia Medica",
    shortTitle: "Kent's Repertory",
    author: "James Tyler Kent, A.M., M.D.",
    category: "Core Repertory Reference",
    edition: "Complete 2,834-Page Repertory Edition",
    pages: 2834,
    sizeLabel: "14.1 MB",
    fileUrl: "/books/kents-repertory.pdf",
    description:
      "Complete 2,834-page chapter-by-chapter clinical repertory by Dr. James Tyler Kent, featuring all five foundational practical guides: How to Study the Repertory, How to Use the Repertory, Repertorising, The Grading of Symptoms, and \"Eliminating\" Symptoms.",
  },
];

const STUDY_BOOK_ALIASES: Record<string, string> = {
  boericke: "boericke-mm-rep",
  "boericke-mm": "boericke-mm-rep",
  "boericke-repertory": "boericke-mm-rep",
  organon: "organon-of-medicine",
  allen: "allens-keynotes",
  nash: "nash-leaders",
  "kents-materia-medica": "kent-materia-medica",
  "kents-philosophy": "kent-homoeopathic-philosophy",
  "kents-repertory": "kent-repertory",
  "kent-repertory.pdf": "kent-repertory",
};

export function resolveStudyBook(bookIdOrAlias?: string | null): StudyBookMeta {
  const raw = (bookIdOrAlias || "").trim().toLowerCase();
  if (!raw) return STUDY_BOOKS[0];

  const normalized = raw.endsWith(".pdf") ? raw.slice(0, -4) : raw;
  const aliasTarget = STUDY_BOOK_ALIASES[raw] ?? STUDY_BOOK_ALIASES[normalized];
  if (aliasTarget) {
    const byAlias = STUDY_BOOKS.find((b) => b.id === aliasTarget);
    if (byAlias) return byAlias;
  }

  return (
    STUDY_BOOKS.find((b) => {
      if (b.id.toLowerCase() === normalized) return true;
      const slug = b.fileUrl.split("/").pop()?.replace(/\.pdf$/i, "").toLowerCase();
      return slug === normalized;
    }) ?? STUDY_BOOKS[0]
  );
}

export const HIGHLIGHT_COLORS: Array<{
  id: HighlightColor;
  label: string;
  hex: string;
  rgba: string;
}> = [
  { id: "yellow", label: "Amber Yellow", hex: "#FACC15", rgba: "rgba(250, 204, 21, 0.36)" },
  { id: "green", label: "Sage Mint", hex: "#34D399", rgba: "rgba(52, 211, 153, 0.32)" },
  { id: "blue", label: "Calm Sky", hex: "#38BDF8", rgba: "rgba(56, 189, 248, 0.32)" },
  { id: "pink", label: "Rose Coral", hex: "#FB7185", rgba: "rgba(251, 113, 133, 0.32)" },
];

export function emptyStudyBookState(bookId: string): StudyBookState {
  return {
    bookId,
    lastPage: 1,
    bookmarks: [],
    highlights: [],
    strokes: [],
    pageNotes: {},
    updatedAt: "",
  };
}
