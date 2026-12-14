/**
 * Idempotently builds `vitalis/data/runtime/lexicon-seeds.json.gz` (~90 KB)
 * for `/api/admin/clean-writing` spellcheck enrichment AND lightweight
 * `clinicalProfileRemedyIds` / `therapeuticGuideCount` init metadata.
 *
 * Usage:
 *   node vitalis/scripts/build-lexicon-seeds.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const WORK_DIR = process.cwd();
const RUNTIME_DIR = path.join(WORK_DIR, "vitalis", "data", "runtime");

function readGz(filename) {
  return JSON.parse(
    zlib.gunzipSync(fs.readFileSync(path.join(RUNTIME_DIR, filename))).toString("utf8")
  );
}

function main() {
  const uni = readGz("unified-rep.json.gz");
  const boericke = readGz("boericke-mm.json.gz");
  const study = readGz("study-mm.json.gz");
  const classical = readGz("classical-mm.json.gz");
  const tax = readGz("remedy-taxonomy.json.gz");
  const syn = readGz("clinical-synonyms.json.gz");
  const phil = readGz("philosophy-corpus.json.gz");

  const freqMap = new Map();
  const remedyWords = new Set();
  const twoWordRemedies = [];
  const seenPairs = new Set();

  const bump = (w, amt) => {
    if (w.length < 5) return;
    freqMap.set(w, (freqMap.get(w) || 0) + amt);
  };

  for (const r of uni.remedies || []) {
    const totalRubrics = uni.remedyRubricTotals?.[String(r.id)] || 0;
    const cleanWords = String(r.name || "")
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3);
    for (const w of cleanWords) {
      if (w.length >= 5) {
        remedyWords.add(w);
        bump(w, 600 + Math.min(2000, totalRubrics));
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

  for (const t of uni.rubrics || []) {
    for (const w of String(t[4] || "").toLowerCase().split(/[^a-z]+/)) {
      bump(w, 1);
    }
  }

  const clinicalProfileIds = new Set();
  const mmLists = [
    boericke.chapters || [],
    study.allen || [],
    study.kent || [],
    study.nash || [],
    classical.hahnemann || [],
    classical.boger || [],
    classical.clarke || [],
    classical.hering || [],
    classical.farrington || [],
  ];

  for (const list of mmLists) {
    for (const ch of list) {
      const hasContent = (ch.sections || []).some((s) => Boolean(s.content));
      if (ch.remedyId > 0 && hasContent) {
        clinicalProfileIds.add(ch.remedyId);
      }
      for (const sec of ch.sections || []) {
        if (!sec.content) continue;
        for (const w of `${sec.heading || ""} ${sec.content}`
          .toLowerCase()
          .split(/[^a-z]+/)) {
          bump(w, 1);
        }
      }
    }
  }

  for (const [k, vals] of Object.entries(syn.tokenSynonyms || {})) {
    for (const w of [k, ...vals].join(" ").toLowerCase().split(/[^a-z]+/)) {
      bump(w, 30);
    }
  }

  for (const entry of Object.values(tax.entries || {})) {
    if (!entry.family) continue;
    for (const w of entry.family.toLowerCase().split(/[^a-z]+/)) {
      bump(w, 30);
    }
  }

  const entries = [];
  for (const [word, freq] of freqMap.entries()) {
    const isRemedy = remedyWords.has(word);
    const minFreq = word.length >= 7 ? 8 : 25;
    if (!isRemedy && freq < minFreq) continue;
    entries.push([word, freq, isRemedy ? 1 : 0]);
  }
  entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const payload = {
    entries,
    twoWordRemedies,
    clinicalProfileRemedyIds: Array.from(clinicalProfileIds).sort((a, b) => a - b),
    therapeuticGuideCount: (phil.entries || []).length,
  };

  const outPath = path.join(RUNTIME_DIR, "lexicon-seeds.json.gz");
  fs.writeFileSync(outPath, zlib.gzipSync(JSON.stringify(payload), { level: 9 }));

  console.log(
    `Built lexicon-seeds.json.gz (${fs.statSync(outPath).size} bytes): entries=${entries.length}, twoWordRemedies=${twoWordRemedies.length}, clinicalProfileIds=${payload.clinicalProfileRemedyIds.length}, therapeuticGuideCount=${payload.therapeuticGuideCount}`
  );
}

main();
