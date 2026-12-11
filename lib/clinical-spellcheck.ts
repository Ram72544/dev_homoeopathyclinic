import { getRepertoryLexiconSeeds } from "./repertory-engine";

interface LexiconEntry {
  word: string;
  freq: number;
  isRemedy: boolean;
}

interface ClinicalLexicon {
  exactWords: Set<string>;
  bucketsByFirstChar: Map<string, LexiconEntry[]>;
  twoWordRemedies: Array<{ first: string; second: string }>;
}

const PROTECTED_CLINIC_WORDS = new Set([
  "affective",
  "patient",
  "patients",
  "normal",
  "abnormal",
  "history",
  "treatment",
  "physical",
  "mental",
  "general",
  "stools",
  "stool",
  "urine",
  "thirst",
  "sleep",
  "dreams",
  "dream",
  "weight",
  "height",
  "desire",
  "desires",
  "aversion",
  "aversions",
  "thermal",
  "chilly",
  "appetite",
  "tongue",
  "coated",
  "clean",
  "moist",
  "bowel",
  "menses",
  "menstrual",
  "followup",
  "follow",
  "revisit",
  "complaint",
  "complaints",
  "diagnosis",
  "remedy",
  "remedies",
  "potency",
  "dosage",
  "morning",
  "evening",
  "night",
  "afternoon",
  "today",
  "yesterday",
  "months",
  "weeks",
  "years",
  "daily",
  "weekly",
  "sweet",
  "salty",
  "spicy",
  "nariyal",
  "paneer",
  "chawal",
  "badam",
  "khichdi",
  "paratha",
  "chapati",
  "dalda",
]);

const CORE_CLINICAL_TERMS = [
  "headache",
  "migraine",
  "amelioration",
  "aggravation",
  "constipation",
  "diarrhoea",
  "flatulence",
  "indigestion",
  "acidity",
  "sinusitis",
  "bronchitis",
  "asthma",
  "allergy",
  "allergic",
  "eczema",
  "psoriasis",
  "dermatitis",
  "alopecia",
  "thyroid",
  "hypothyroidism",
  "hyperthyroidism",
  "arthritis",
  "rheumatism",
  "neuralgia",
  "palpitation",
  "perspiration",
  "restlessness",
  "insomnia",
  "vertigo",
  "nausea",
  "vomiting",
  "stiffness",
  "swelling",
  "itching",
  "eruption",
  "ulceration",
  "weakness",
  "epistaxis",
  "photophobia",
  "dyspepsia",
  "leucorrhoea",
  "haemorrhoids",
  "menstruation",
  "inflammation",
  "sensitiveness",
];

const SKIP_SINGLE_TOKEN_PREFIX_RE = /^(?:patient(?:\s+name)?|name|diet|address)\s*[-:>]/i;

const globalForLex = globalThis as typeof globalThis & {
  __clinicalLexicon?: ClinicalLexicon;
};

function buildClinicalLexicon(): ClinicalLexicon {
  if (globalForLex.__clinicalLexicon) {
    return globalForLex.__clinicalLexicon;
  }

  const { remedies, rubricSearchList, mmSearchList } = getRepertoryLexiconSeeds();
  const freqMap = new Map<string, number>();
  const remedyWords = new Set<string>();
  const twoWordRemedies: Array<{ first: string; second: string }> = [];
  const seenPairs = new Set<string>();

  const bump = (w: string, amount: number) => {
    if (w.length < 5) return;
    freqMap.set(w, (freqMap.get(w) || 0) + amount);
  };

  for (const w of PROTECTED_CLINIC_WORDS) {
    freqMap.set(w, 10000);
  }
  for (const w of CORE_CLINICAL_TERMS) {
    freqMap.set(w, (freqMap.get(w) || 0) + 5000);
  }

  for (const rem of remedies) {
    const cleanWords = rem.name
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3);
    for (const w of cleanWords) {
      if (w.length >= 5) {
        remedyWords.add(w);
        bump(w, 600 + Math.min(2000, rem.totalRubrics));
      }
    }
    if (cleanWords.length >= 2) {
      const pairKey = `${cleanWords[0]} ${cleanWords[1]}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        twoWordRemedies.push({ first: cleanWords[0], second: cleanWords[1] });
      }
    }
  }

  for (const item of rubricSearchList) {
    const words = item.lowerPath.split(/[^a-z]+/);
    for (const w of words) {
      if (w.length >= 5) {
        bump(w, 1);
      }
    }
  }

  for (const mm of mmSearchList) {
    const words = mm.lowerText.split(/[^a-z]+/);
    for (const w of words) {
      if (w.length >= 5) {
        bump(w, 1);
      }
    }
  }

  const exactWords = new Set<string>(PROTECTED_CLINIC_WORDS);
  const bucketsByFirstChar = new Map<string, LexiconEntry[]>();

  for (const [word, freq] of freqMap.entries()) {
    const isRemedy = remedyWords.has(word);
    // Require strong empirical backing in Repertory / Boericke MM (or official remedy list)
    const minFreq = word.length >= 7 ? 8 : 25;
    if (!isRemedy && freq < minFreq) continue;

    exactWords.add(word);
    const first = word[0];
    const bucket = bucketsByFirstChar.get(first) || [];
    bucket.push({ word, freq, isRemedy });
    bucketsByFirstChar.set(first, bucket);
  }

  for (const bucket of bucketsByFirstChar.values()) {
    bucket.sort((a, b) => b.freq - a.freq);
  }

  const lex: ClinicalLexicon = {
    exactWords,
    bucketsByFirstChar,
    twoWordRemedies,
  };
  globalForLex.__clinicalLexicon = lex;
  return lex;
}

/** Optimal string alignment distance capped at 1 edit (insert, delete, substitute, adjacent swap). */
function isWithinDistanceOne(a: string, b: string): boolean {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > 1) return false;
  if (a === b) return true;

  if (lenA === lenB) {
    let diff = 0;
    let firstIdx = -1;
    let secondIdx = -1;
    for (let i = 0; i < lenA; i++) {
      if (a[i] !== b[i]) {
        diff++;
        if (diff === 1) firstIdx = i;
        else if (diff === 2) secondIdx = i;
        else return false;
      }
    }
    if (diff === 1) return true;
    // Single adjacent transposition (e.g. "thrist" <-> "thirst")
    return (
      diff === 2 &&
      secondIdx === firstIdx + 1 &&
      a[firstIdx] === b[secondIdx] &&
      a[secondIdx] === b[firstIdx]
    );
  }

  // Insertion / deletion of 1 char
  const shorter = lenA < lenB ? a : b;
  const longer = lenA < lenB ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i++;
      j++;
    } else {
      if (skipped) return false;
      skipped = true;
      j++;
    }
  }
  return true;
}

function matchCasing(original: string, correctedLower: string): string {
  if (!correctedLower) return original;
  if (original === original.toUpperCase() && original.length > 1) {
    return correctedLower.toUpperCase();
  }
  const firstUpper =
    original[0] && original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase();
  if (firstUpper) {
    return correctedLower[0].toUpperCase() + correctedLower.slice(1);
  }
  return correctedLower;
}

function correctSingleWord(word: string, lex: ClinicalLexicon): string {
  if (word.length < 5 || !/^[A-Za-z]+$/.test(word)) return word;
  const lower = word.toLowerCase();
  if (lex.exactWords.has(lower)) return word;

  const bucket = lex.bucketsByFirstChar.get(lower[0]);
  if (!bucket) return word;

  // For shorter 5-letter tokens, require last-char match OR high-frequency remedy/clinical word
  const isShort = lower.length <= 5;
  for (const entry of bucket) {
    if (Math.abs(entry.word.length - lower.length) > 1) continue;
    if (isShort && entry.freq < 120 && entry.word[entry.word.length - 1] !== lower[lower.length - 1]) {
      continue;
    }
    if (!entry.isRemedy && entry.freq < (lower.length >= 7 ? 15 : 60)) {
      continue;
    }
    if (isWithinDistanceOne(lower, entry.word)) {
      return matchCasing(word, entry.word);
    }
  }

  return word;
}

/** Verify and auto-correct clinical terms and homoeopathic remedies using the clinic Repertory & Boericke MM dataset. */
export function correctClinicalTextWithRepertory(text: string): string {
  if (!text.trim()) return text;
  const lex = buildClinicalLexicon();

  const lines = text.split("\n").map((line) => {
    const skipSingle = SKIP_SINGLE_TOKEN_PREFIX_RE.test(line.trim());
    const tokens = line.split(/([A-Za-z]+)/);

    // First pass: catch 2-word binomial remedies like "Nux vomca" -> "Nux vomica"
    for (let i = 1; i + 2 < tokens.length; i += 2) {
      const t1 = tokens[i];
      const sep = tokens[i + 1];
      const t2 = tokens[i + 2];
      if (!t1 || !t2 || sep !== " ") continue;
      const l1 = t1.toLowerCase();
      const l2 = t2.toLowerCase();
      if (l1.length < 3 || l2.length < 4) continue;

      for (const pair of lex.twoWordRemedies) {
        if (pair.first[0] !== l1[0] || pair.second[0] !== l2[0]) continue;
        if (isWithinDistanceOne(l1, pair.first) && isWithinDistanceOne(l2, pair.second)) {
          tokens[i] = matchCasing(t1, pair.first);
          tokens[i + 2] = matchCasing(t2, pair.second);
          break;
        }
      }
    }

    if (skipSingle) {
      return tokens.join("");
    }

    // Second pass: single clinical/remedy words (>= 5 letters)
    for (let i = 1; i < tokens.length; i += 2) {
      tokens[i] = correctSingleWord(tokens[i], lex);
    }
    return tokens.join("");
  });

  return lines.join("\n");
}

export function correctClinicalLinesWithRepertory(lines: string[]): string[] {
  return lines.map((line) => correctClinicalTextWithRepertory(line));
}
