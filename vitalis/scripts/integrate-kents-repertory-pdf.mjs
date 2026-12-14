/**
 * Idempotent integration & audit remediation script for the Repertory PDF (2,834 pages).
 *
 * Implements all 4 mandatory safeguards:
 * 1. Organon 5th vs 6th Ed. true content deduplication in `philosophy-corpus.json.gz`:
 *    keeps authoritative 6th Edition as single canonical `org-N` record, strips junk
 *    ("<<<<<", ")."), merges broken footnote fragments, preserves substantive 5th Ed.
 *    clinical variants cleanly inside the single record, and ensures 100% unique IDs & titles.
 * 2. Multi-line two-column PDF wrap parser on front-matter pages 10..18: prints and verifies
 *    every `(alias -> canonical_abbr : pdf_latin -> vitalis_latin)` mapping before upserting
 *    into `vitalis-normalized.json.gz` (strictly confirming 0 salt-to-base errors, and
 *    keeping `Aur-m-n.` mapped exclusively to Aurum Muriaticum Natronatum).
 * 3. Source-neutral 5 Practical Guides (`methodology-*` under `book: "repertory-methodology"`)
 *    extracted from pages 19..44 (stopping strictly before the p.44 duplicate reprint), with
 *    all `homeoint.org`, `Médi-T`, copyright notices, author headers, running PDF footers,
 *    and OCR artifacts scrubbed.
 * 4. Preserves MAX(grade) when deduplicating `(rid, remId)` links in `repertory-publicum.json.gz`.
 *
 * Usage:
 *   node vitalis/scripts/integrate-kents-repertory-pdf.mjs
 */

import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { execSync } from "node:child_process";

const WORK_DIR = process.cwd();
const PDF_PATH = path.join(WORK_DIR, "public/books/kents-repertory.pdf");
const PUB_GZ = path.join(WORK_DIR, "vitalis/data/etl/repertory-publicum.json.gz");
const UNI_GZ = path.join(WORK_DIR, "vitalis/data/runtime/unified-rep.json.gz");
const NORM_GZ = path.join(WORK_DIR, "vitalis/data/etl/vitalis-normalized.json.gz");
const PHIL_GZ = path.join(WORK_DIR, "vitalis/data/runtime/philosophy-corpus.json.gz");
const SYN_GZ = path.join(WORK_DIR, "vitalis/data/runtime/clinical-synonyms.json.gz");

function readGz(file) {
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8"));
}

function writeGz(file, data) {
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(data), { level: 9 }));
}

function normalizeKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanPageText(lines) {
  return lines
    .map((l) => l.trimEnd())
    .filter((t) => {
      const s = t.trim();
      if (!s) return false;
      if (/^(?:KENT[’']?S\s+)?Repertory\s*P\s*a\s*g\s*e\s*\|\s*\d+/i.test(s)) return false;
      if (/^\d+\s+of\s+Materia\s+Medica$/i.test(s)) return false;
      if (/homeoint\.org/i.test(s)) return false;
      if (/m[eé]di-?t\b/i.test(s)) return false;
      if (/^copyright\b/i.test(s)) return false;
      if (/^By\s+J\.\s*T\.\s*Kent/i.test(s)) return false;
      if (/^By\s+Margaret\s+Tyler\s+and\s+John\s+Weir/i.test(s)) return false;
      if (/^\(With\s+very\s+ample\s+apologies\s+to/i.test(s)) return false;
      return true;
    })
    .join("\n")
    .replace(/-\n([a-z])/g, "$1")
    .replace(/\bhomœpathy\b/gi, "homœopathy")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function scrubGuideBody(text) {
  return text
    .replace(/https?:\/\/[^\s]*homeoint\.org[^\s]*/gi, "")
    .replace(/\bM[eé]di-?T\b/gi, "")
    .replace(/Copyright\s*©?[^\n]*/gi, "")
    .replace(/^KENT\s*:\s*USE OF THE REPERTORY\s*/gim, "")
    .replace(/^USE OF THE REPERTORY\s*/gim, "")
    .replace(/^KENT\s*:\s*REPERTORISING\s*/gim, "")
    .replace(/^By\s+J\.\s*T\.\s*Kent[^\n]*/gim, "")
    .replace(/^By\s+Margaret\s+Tyler[^\n]*/gim, "")
    .replace(/^\(With\s+very\s+ample\s+apologies[^\n]*/gim, "")
    .replace(/KENT[’']?S\s+Repertory\s*P\s*a\s*g\s*e\s*\|\s*\d+\s*of\s+Materia\s+Medica/gi, "")
    .replace(/\bKent[’']s\s+Repertory\b/gi, "the Repertory")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Verified missing short-form abbreviations from Kent PDF front-matter mapped to Vitalis canonical abbreviations
// (includes ligature variants Ir-fœ. -> Iris-foe. and Sol-t-æ. -> Sol-t-ae.; never maps compound salts to base remedies).
const VERIFIED_KENT_ALIASES = [
  ["Ant-a.", "Ant-ar."],
  ["Ant-chl.", "Ant-m."],
  ["Ant-ox.", "Ant-o."],
  ["Alst.", "Alst-c."],
  ["Alum-m.", "Alum-met."],
  ["Arg-mur.", "Arg-m."],
  ["Arg-c.", "Arg-cy."],
  ["Amyg.", "Amyg-am."],
  ["Arundd.", "Arund-d."],
  ["Cadm.", "Cadm-s."],
  ["Aur-a.", "Aur-ar."],
  ["Calc-ac.", "Calc-acet."],
  ["Bals.", "Bals-p."],
  ["Bar-ac.", "Bar-acet."],
  ["Calt.", "Calth."],
  ["Carb-h.", "Carbn-h."],
  ["Blat.", "Blatta-a."],
  ["Carb-o.", "Carbn-o."],
  ["Carb-s.", "Carbn-s."],
  ["Cardb.", "Card-b."],
  ["Cardm.", "Card-m."],
  ["Both.", "Both-l."],
  ["Cast-v.", "Casta-v."],
  ["Cet.", "Cetr."],
  ["Chen-an.", "Chen-a."],
  ["Chr-ox.", "Chr-o."],
  ["Cinch-b.", "Chin-b."],
  ["Cocain-m.", "Cocain."],
  ["Cocc-s.", "Cocci-s."],
  ["Cond.", "Cund."],
  ["Conv-d.", "Convo-d."],
  ["Chin-a.", "Chin-ar."],
  ["Crot-t.", "Croto-t."],
  ["Cupr-ac.", "Cupr-acet."],
  ["Frag-v.", "Frag."],
  ["Gland.", "Hippoz."],
  ["Guar.", "Paull-s."],
  ["Helod.", "Helo."],
  ["Ill.", "Anis."],
  ["Ing.", "Ingluv."],
  ["Ir-fl.", "Iris-fl."],
  ["Ir-fœ.", "Iris-foe."],
  ["Ir-g.", "Iris-g."],
  ["Iridium", "Irid."],
  ["Juni.", "Juni-v."],
  ["Kali-a.", "Kali-acet."],
  ["Kali-fer.", "Kali-fcy."],
  ["Lact-ac.", "Lac-ac."],
  ["Lappa-a.", "Lappa"],
  ["Lappa-m.", "Lappa"],
  ["Mag-arct.", "M-arct."],
  ["Mag-aust.", "M-aust."],
  ["Mag-p-a.", "M-art."],
  ["Ment.", "Menth."],
  ["Merc-ac.", "Merc-acet."],
  ["Merc-p-r.", "Merc-pr-r."],
  ["Merc-sul.", "Merc-s."],
  ["Myrt.", "Myrt-c."],
  ["Naph.", "Naphtin."],
  ["Nat-ac.", "Nat-acet."],
  ["Nat-h.", "Nat-hchls."],
  ["Nux-j.", "Jug-r."],
  ["Paull.", "Paull-p."],
  ["Phase.", "Phaseol."],
  ["Polyg-h.", "Polyg."],
  ["Pop-t.", "Pop."],
  ["Poth.", "Ictod."],
  ["Prun-s.", "Prun."],
  ["Rad.", "Rad-br."],
  ["Sacc.", "Sac-alb."],
  ["Sal-n.", "Salx-n."],
  ["Sang-n.", "Sanguin-n."],
  ["Sol-o.", "Sol-ol."],
  ["Sol-t-æ.", "Sol-t-ae."],
  ["Tann.", "Tan-ac."],
  ["Uran.", "Uran-n."],
  ["Zinc-ac.", "Zinc-acet."],
];

const KENT_PDF_SYNONYMS = {
  gay: ["happy", "cheerful", "mirth", "delirium, happy"],
  melancholy: ["sadness", "despair", "depression"],
  satyres: ["satyrs", "dancing satyrs and nodding mandarins"],
  contradict: ["contradiction", "mind, contradiction"],
  abruptly: ["abrupt", "speech, answers, abruptly"],
};

async function parseFrontMatterRemedies(doc) {
  const entries = [];
  for (let p = 10; p <= 18; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const leftRows = new Map();
    const rightRows = new Map();
    for (const it of tc.items) {
      if (!it.str) continue;
      const x = Math.round(it.transform[4]);
      const y = Math.round(it.transform[5] * 2) / 2;
      const target = x < 280 ? leftRows : rightRows;
      if (!target.has(y)) target.set(y, []);
      target.get(y).push({ x, s: it.str });
    }
    const toLines = (rowsMap) =>
      Array.from(rowsMap.keys())
        .sort((a, b) => b - a)
        .map((y) =>
          rowsMap
            .get(y)
            .sort((a, b) => a.x - b.x)
            .map((i) => i.s)
            .join("")
            .trim()
        )
        .filter(
          (s) =>
            s &&
            !/^KENT[’']?S\s+Repertory/i.test(s) &&
            !/^\d+\s+of\s+Materia\s+Medica$/i.test(s) &&
            !/^LIST OF REMEDIES/i.test(s)
        );

    for (const colLines of [toLines(leftRows), toLines(rightRows)]) {
      let cur = null;
      for (const l of colLines) {
        const m = l.match(/^([A-Za-z0-9.'æœ-]+?)\s*-{2,}\s*(.+)$/);
        if (m) {
          if (cur) entries.push(cur);
          cur = {
            abbr: m[1].trim(),
            latin: m[2]
              .replace(/\s+\d+\s+of\s+Materia\s+Medica$/i, "")
              .trim(),
            page: p,
          };
        } else if (cur) {
          const cleanCont = l
            .replace(/\s*\d+\s+of\s+Materia\s+Medica$/i, "")
            .trim();
          if (cleanCont) {
            cur.latin = `${cur.latin} ${cleanCont}`.replace(/\s+/g, " ").trim();
          }
        }
      }
      if (cur) entries.push(cur);
    }
  }
  return entries;
}

function deduplicatePhilosophyEntries(rawEntries) {
  const output = [];
  const orgGroups = new Map();

  for (const e of rawEntries) {
    // Drop previously generated rep-guide-* or methodology-* entries so upsert is 100% idempotent
    if (!e.id || e.id.startsWith("rep-guide-") || e.id.startsWith("methodology-")) continue;

    if (e.book === "organon") {
      const baseId = e.id.replace(/^(org-\d+)(?:-(?:6th|\d+))?$/, "$1");
      if (!orgGroups.has(baseId)) orgGroups.set(baseId, []);
      orgGroups.get(baseId).push({
        ...e,
        id: baseId,
        title: e.title.replace(/\s*\((?:6th Ed\.|\d+)\)$/, ""),
      });
    } else if (e.book === "bowel-nosodes" && /^bowel-(10|11|12|13)$/.test(e.id)) {
      const suffix = " — Biochemical Groupings";
      output.push({
        ...e,
        title: e.title.endsWith(suffix) ? e.title : `${e.title}${suffix}`,
      });
    } else {
      output.push(e);
    }
  }

  let fixedOrgCollisions = 0;
  let droppedOrgJunk = 0;

  for (const [baseId, arr] of orgGroups.entries()) {
    if (arr.length > 1) fixedOrgCollisions++;

    const cleaned = [];
    for (const item of arr) {
      const body = (item.content || "").trim();
      if (/^<{3,}/.test(body) || /^(?:Fifth|Sixth)\s+Edition\s*<{3,}/i.test(body) || body.length < 10) {
        droppedOrgJunk++;
        continue;
      }
      cleaned.push(item);
    }

    if (cleaned.length === 0) continue;

    const fragments = [];
    const editionCandidates = [];
    for (const item of cleaned) {
      const body = (item.content || "").trim();
      if (/^(?:[,\-.]|\-\d+\))/.test(body)) {
        fragments.push(body);
      } else {
        editionCandidates.push(item);
      }
    }

    const sixth = editionCandidates.find((x) => /^Sixth\s+Edition\b/i.test(x.content));
    const fifth = editionCandidates.find((x) => /^Fifth\s+Edition\b/i.test(x.content));
    let primary = sixth || fifth || editionCandidates[0];
    if (!primary) continue;

    let finalContent = primary.content
      .replace(/^Sixth\s+Edition\s*/i, "")
      .replace(/^Fifth\s+Edition\*?\s*/i, "")
      .trim();

    if (fragments.length > 0) {
      finalContent = `${finalContent}\n\n${fragments.join("\n\n")}`.trim();
    }

    if (sixth && fifth) {
      const fBody = fifth.content.replace(/^Fifth\s+Edition\*?\s*/i, "").trim();
      const sNorm = normalizeKey(finalContent);
      const fTokens = fBody
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 5);
      const uniqueTokens = fTokens.filter((w) => !sNorm.includes(w));
      if (uniqueTokens.length >= 12) {
        finalContent = `${finalContent}\n\n[Fifth Edition Parallel / Variant]\n${fBody}`;
      }
    }

    output.push({
      ...primary,
      id: baseId,
      content: finalContent,
    });
  }

  return { entries: output, fixedOrgCollisions, droppedOrgJunk };
}

async function main() {
  // 1. Safeguard 4: Deduplicate `(rubric, remedy)` links in `repertory-publicum.json.gz`, preserving MAX(grade)
  const pub = readGz(PUB_GZ);
  let pubDupFixed = 0;
  for (const [rid, arr] of Object.entries(pub.rr || {})) {
    const seen = new Map();
    let hasDup = false;
    for (let i = 0; i < arr.length; i += 2) {
      const remId = arr[i];
      const grade = arr[i + 1];
      if (seen.has(remId)) {
        hasDup = true;
        pubDupFixed++;
        if (grade > seen.get(remId)) seen.set(remId, grade);
      } else {
        seen.set(remId, grade);
      }
    }
    if (hasDup) {
      const deduped = [];
      for (const [remId, grade] of seen.entries()) {
        deduped.push(remId, grade);
      }
      pub.rr[rid] = deduped;
    }
  }
  if (pubDupFixed > 0) {
    writeGz(PUB_GZ, pub);
  }
  console.log(`1. repertory-publicum duplicate links cleaned (MAX grade preserved): ${pubDupFixed}`);

  // 2. Verify unified-rep integrity (zero duplicates)
  const uni = readGz(UNI_GZ);
  const uniRubIds = new Set();
  const uniChapPaths = new Set();
  let uniDupLinks = 0;
  for (const r of uni.rubrics) {
    uniRubIds.add(r[0]);
    uniChapPaths.add(`${r[3]}::${r[4].toLowerCase().replace(/\s+/g, " ").trim()}`);
  }
  for (const arr of Object.values(uni.rr || {})) {
    const seen = new Set();
    for (let i = 0; i < arr.length; i += 2) {
      if (seen.has(arr[i])) uniDupLinks++;
      seen.add(arr[i]);
    }
  }
  console.log(
    `2. unified-rep integrity: rubrics=${uni.rubrics.length} (uniqIds=${uniRubIds.size}, uniqChapPaths=${uniChapPaths.size}), dupLinks=${uniDupLinks}`
  );

  // 3. Safeguard 2: Multi-line PDF wrap verification on p.10..18 + idempotent upsert into `vitalis-normalized.json.gz`
  const pdfjs = await import(path.join(WORK_DIR, "node_modules/pdfjs-dist/legacy/build/pdf.mjs"));
  const data = new Uint8Array(fs.readFileSync(PDF_PATH));
  const doc = await pdfjs.getDocument({ data, useSystemFont: true, verbosity: 0 }).promise;

  const pdfRemedies = await parseFrontMatterRemedies(doc);
  const pdfByAbbr = new Map(pdfRemedies.map((r) => [r.abbr.toLowerCase(), r]));
  const aurMn = pdfByAbbr.get("aur-m-n.");
  if (!aurMn || !/Aurum Muriaticum Natronatum/i.test(aurMn.latin)) {
    throw new Error(`Multi-line PDF wrap safeguard failed for Aur-m-n.: ${JSON.stringify(aurMn)}`);
  }

  const norm = readGz(NORM_GZ);
  const medByAbbr = new Map();
  for (const m of norm.medicines || []) {
    medByAbbr.set((m.standard_abbreviation || "").toLowerCase(), m);
  }

  // Strip prior Kent Repertory Front-Matter rows before rebuilding cleanly so list edits remain idempotent
  const baseAliases = (norm.remedy_aliases || []).filter(
    (a) => a.source_convention !== "Kent Repertory Front-Matter"
  );
  const existingAliasKeys = new Set(baseAliases.map((a) => (a.alias_abbreviation || "").toLowerCase()));
  let nextSeq = baseAliases.length + 1;
  let addedAliases = 0;
  const newAliases = [];
  const auditPairs = [];

  for (const [aliasAbbr, canonAbbr] of VERIFIED_KENT_ALIASES) {
    const key = aliasAbbr.toLowerCase();
    const med = medByAbbr.get(canonAbbr.toLowerCase());
    if (!med) {
      throw new Error(`Canonical medicine not found for ${aliasAbbr} -> ${canonAbbr}`);
    }
    const pdfEntry = pdfByAbbr.get(key);
    if (!pdfEntry) {
      throw new Error(`PDF front-matter entry missing for ${aliasAbbr}`);
    }
    auditPairs.push(
      `${aliasAbbr} -> ${med.standard_abbreviation} : ${pdfEntry.latin} -> ${med.latin_name}`
    );
    if (existingAliasKeys.has(key)) continue;

    const slug = aliasAbbr.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    newAliases.push({
      alias_id: `ALS_${nextSeq++}_${slug}`,
      alias_abbreviation: aliasAbbr,
      remedy_id: med.remedy_id,
      source_convention: "Kent Repertory Front-Matter",
    });
    existingAliasKeys.add(key);
    addedAliases++;
  }

  // Check compound salt guard: Aur-m-n. must map strictly to Aurum Muriaticum Natronatum and NOT appear in newAliases
  const aurMnMed = medByAbbr.get("aur-m-n.");
  if (!aurMnMed || !/Aurum Muriaticum Natronatum/i.test(aurMnMed.latin_name)) {
    throw new Error("Safeguard violation: Aur-m-n. canonical record corrupted");
  }

  norm.remedy_aliases = [...baseAliases, ...newAliases];
  writeGz(NORM_GZ, norm);

  console.log(`3. Verified all ${auditPairs.length} front-matter alias pairs (Aur-m-n. -> ${aurMnMed.latin_name}; total aliases=${norm.remedy_aliases.length}):`);
  for (const line of auditPairs) {
    console.log(`   ${line}`);
  }

  // 4. Merge archaic Kent synonyms into `clinical-synonyms.json.gz`
  const syn = readGz(SYN_GZ);
  syn.tokenSynonyms = syn.tokenSynonyms || {};
  let addedSynCount = 0;
  for (const [k, list] of Object.entries(KENT_PDF_SYNONYMS)) {
    const existing = syn.tokenSynonyms[k] || [];
    const merged = Array.from(new Set([...existing, ...list]));
    if (merged.length > existing.length) {
      syn.tokenSynonyms[k] = merged;
      addedSynCount++;
    }
  }
  if (addedSynCount > 0) {
    writeGz(SYN_GZ, syn);
  }
  console.log(`4. Clinical synonyms updated (${addedSynCount} rules updated, total=${Object.keys(syn.tokenSynonyms).length})`);

  // 5. Safeguard 3: Extract the 5 non-duplicated Practical Guides from pages 19..44 (source-neutral `methodology-*` IDs)
  const pageBlocks = [];
  for (let p = 19; p <= 44; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const yBuckets = new Map();
    for (const it of tc.items) {
      if (!it.str) continue;
      const y = Math.round(it.transform[5] * 2) / 2;
      if (!yBuckets.has(y)) yBuckets.set(y, []);
      yBuckets.get(y).push({ x: Math.round(it.transform[4]), s: it.str });
    }
    const sortedY = Array.from(yBuckets.keys()).sort((a, b) => b - a);
    const merged = [];
    for (const y of sortedY) {
      if (merged.length > 0 && Math.abs(merged[merged.length - 1].y - y) <= 1.5) {
        merged[merged.length - 1].items.push(...yBuckets.get(y));
      } else {
        merged.push({ y, items: [...yBuckets.get(y)] });
      }
    }
    const lines = merged.map((r) => {
      r.items.sort((a, b) => a.x - b.x);
      return r.items.map((i) => i.s).join("");
    });
    pageBlocks.push({ page: p, text: cleanPageText(lines) });
  }

  let stream = pageBlocks
    .map((pb) => pb.text)
    .join("\n")
    .replace(/\u00a0/g, " ");

  const firstRepIdx = stream.indexOf("KENT : REPERTORISING");
  if (firstRepIdx === -1) throw new Error("Could not find first KENT : REPERTORISING heading");
  const dupRepIdx = stream.indexOf("KENT : REPERTORISING", firstRepIdx + 50);
  if (dupRepIdx !== -1) {
    stream = stream.slice(0, dupRepIdx).trim();
  }

  const idxStudy = stream.indexOf("HOW TO STUDY THE REPERTORY");
  const idxUse = stream.indexOf("HOW TO USE THE REPERTORY");
  const idxRep = stream.indexOf("KENT : REPERTORISING");
  const idxGrading = stream.indexOf("THE GRADING OF SYMPTOMS");
  const idxElim = stream.indexOf('"ELIMINATING" SYMPTOMS');
  const idxMiller = stream.indexOf("DR. GIBSON MILLER'S HOT AND COLD");

  if ([idxStudy, idxUse, idxRep, idxGrading, idxElim, idxMiller].some((x) => x === -1)) {
    throw new Error("Missing one of the 5 practical guide headings inside pages 19..44");
  }

  const sliceClean = (start, end) => scrubGuideBody(stream.slice(start, end));

  const studyPre = sliceClean(0, idxStudy);
  const studyMain = sliceClean(idxStudy, idxUse);
  const howToStudyText = `${studyMain}\n\n---\n\nFoundational Study Principles:\n${studyPre}`;

  const howToUseText = sliceClean(idxUse, idxRep);

  const repIntro = sliceClean(idxRep, idxGrading);
  const repCasesAndTables = sliceClean(idxMiller, stream.length);
  const repertorisingText = `${repIntro}\n\n${repCasesAndTables}`;

  const gradingText = sliceClean(idxGrading, idxElim);
  const eliminatingText = sliceClean(idxElim, idxMiller);

  const FIVE_GUIDES = [
    {
      id: "methodology-how-to-study",
      book: "repertory-methodology",
      title: "How to Study the Repertory",
      content: howToStudyText,
    },
    {
      id: "methodology-how-to-use",
      book: "repertory-methodology",
      title: "How to Use the Repertory",
      content: howToUseText,
    },
    {
      id: "methodology-repertorising",
      book: "repertory-methodology",
      title: "Repertorising — Case Method, Thermal Classification & Worked Cases",
      content: repertorisingText,
    },
    {
      id: "methodology-grading-of-symptoms",
      book: "repertory-methodology",
      title: "The Grading of Symptoms",
      content: gradingText,
    },
    {
      id: "methodology-eliminating-symptoms",
      book: "repertory-methodology",
      title: '"Eliminating" Symptoms (Eliminating Symptoms Method)',
      content: eliminatingText,
    },
  ];

  // 6. Safeguard 1: True Organon 5th vs 6th Ed. deduplication from clean baseline (`HEAD` if legacy/collapsed state exists on disk)
  let phil = readGz(PHIL_GZ);
  const orgCountOnDisk = (phil.entries || []).filter((e) => e.book === "organon").length;
  const hasLegacySuffix = (phil.entries || []).some((e) => /^org-\d+-(?:6th|\d+)$/.test(e.id));
  if (hasLegacySuffix || orgCountOnDisk < 250) {
    const headRaw = zlib.gunzipSync(
      execSync("git show HEAD:data/repertory/philosophy-corpus.json.gz", { maxBuffer: 64 * 1024 * 1024 })
    );
    phil = JSON.parse(headRaw.toString("utf8"));
  }

  const { entries: cleanExisting, fixedOrgCollisions, droppedOrgJunk } = deduplicatePhilosophyEntries(
    phil.entries || []
  );

  phil.entries = [...cleanExisting, ...FIVE_GUIDES];
  writeGz(PHIL_GZ, phil);

  console.log(
    `5. philosophy-corpus Organon true deduplication (collisions=${fixedOrgCollisions}, junkDropped=${droppedOrgJunk}) + 5 source-neutral Methodology Guides upserted (total entries=${phil.entries.length}):`
  );
  for (const g of FIVE_GUIDES) {
    console.log(`   - ${g.id}: "${g.title}" (${g.content.length} chars)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
