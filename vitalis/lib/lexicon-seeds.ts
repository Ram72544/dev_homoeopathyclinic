import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { getVitalisRuntimeDataDir, VITALIS_RUNTIME_FILES } from "./data-paths";

export interface VitalisLexiconSeeds {
  entries: Array<[string, number, 0 | 1]>;
  twoWordRemedies: Array<{ first: string; second: string }>;
}

const globalForSeeds = globalThis as typeof globalThis & {
  __vitalisLexiconSeeds?: VitalisLexiconSeeds;
};

function readGzipJson<T>(filePath: string): T {
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString("utf8")) as T;
}

/**
 * Lightweight clinical spellcheck seed loader for `/api/admin/clean-writing`.
 * Reads pre-extracted `lexicon-seeds.json.gz` (~85 KB) with fallback to
 * `remedy-taxonomy.json.gz` + `clinical-synonyms.json.gz` (~16 KB), avoiding
 * full 50 MiB Repertory/Materia Medica decompression on handwriting endpoints.
 */
export function getVitalisLexiconSeeds(): VitalisLexiconSeeds {
  if (globalForSeeds.__vitalisLexiconSeeds) {
    return globalForSeeds.__vitalisLexiconSeeds;
  }

  const runtimeDir = getVitalisRuntimeDataDir();
  const seedsPath = path.join(runtimeDir, VITALIS_RUNTIME_FILES.lexiconSeeds);
  if (fs.existsSync(seedsPath)) {
    const parsed = readGzipJson<VitalisLexiconSeeds>(seedsPath);
    globalForSeeds.__vitalisLexiconSeeds = parsed;
    return parsed;
  }

  // Fallback: read only lightweight taxonomy + synonyms (~16 KB compressed)
  const synPath = path.join(runtimeDir, VITALIS_RUNTIME_FILES.clinicalSynonyms);
  const taxPath = path.join(runtimeDir, VITALIS_RUNTIME_FILES.remedyTaxonomy);
  const freq = new Map<string, number>();

  if (fs.existsSync(synPath)) {
    const synRaw = readGzipJson<{ tokenSynonyms?: Record<string, string[]> }>(synPath);
    for (const [k, vals] of Object.entries(synRaw.tokenSynonyms || {})) {
      for (const w of [k, ...vals].join(" ").toLowerCase().split(/[^a-z]+/)) {
        if (w.length >= 5) freq.set(w, (freq.get(w) || 0) + 30);
      }
    }
  }
  if (fs.existsSync(taxPath)) {
    const taxRaw = readGzipJson<{ entries?: Record<string, { family?: string | null }> }>(taxPath);
    for (const entry of Object.values(taxRaw.entries || {})) {
      if (!entry.family) continue;
      for (const w of entry.family.toLowerCase().split(/[^a-z]+/)) {
        if (w.length >= 5) freq.set(w, (freq.get(w) || 0) + 30);
      }
    }
  }

  const fallback: VitalisLexiconSeeds = {
    entries: Array.from(freq.entries()).map(([w, count]) => [w, count, 0]),
    twoWordRemedies: [],
  };
  globalForSeeds.__vitalisLexiconSeeds = fallback;
  return fallback;
}
