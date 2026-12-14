import path from "node:path";

/**
 * Single source of truth for Vitalis filesystem paths.
 * Runtime APIs read exclusively from `VITALIS_RUNTIME_DATA_DIR`;
 * offline ETL/audit scripts may also read/write `VITALIS_ETL_DATA_DIR`.
 */
export function getVitalisRootDir(): string {
  return path.join(process.cwd(), "vitalis");
}

export function getVitalisRuntimeDataDir(): string {
  return path.join(getVitalisRootDir(), "data", "runtime");
}

export function getVitalisEtlDataDir(): string {
  return path.join(getVitalisRootDir(), "data", "etl");
}

export function getVitalisBooksPublicDir(): string {
  return path.join(process.cwd(), "public", "books");
}

export const VITALIS_RUNTIME_FILES = {
  unifiedRep: "unified-rep.json.gz",
  boerickeMm: "boericke-mm.json.gz",
  studyMm: "study-mm.json.gz",
  classicalMm: "classical-mm.json.gz",
  philosophyCorpus: "philosophy-corpus.json.gz",
  remedyTaxonomy: "remedy-taxonomy.json.gz",
  repertoryCrossrefs: "repertory-crossrefs.json.gz",
  remedyRelations: "remedy-relations.json.gz",
  clinicalSynonyms: "clinical-synonyms.json.gz",
  lexiconSeeds: "lexicon-seeds.json.gz",
} as const;
