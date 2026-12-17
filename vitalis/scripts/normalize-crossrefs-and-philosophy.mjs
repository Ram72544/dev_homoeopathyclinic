/**
 * Idempotently remaps `vitalis/data/runtime/repertory-crossrefs.json.gz` from legacy
 * Boericke 1000xxx rubric IDs to canonical Vitalis unified-rep 4000001..4176650 IDs,
 * strips any `repertoryId` source-book leaks, and neutralizes legacy attribution strings
 * ("James Tyler Kent", "Nash Remedy Grouping") in `vitalis/data/runtime/philosophy-corpus.json.gz`.
 *
 * Usage:
 *   node vitalis/scripts/normalize-crossrefs-and-philosophy.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const WORK_DIR = process.cwd();
const RUNTIME_DIR = path.join(WORK_DIR, "vitalis", "data", "runtime");
const ETL_DIR = path.join(WORK_DIR, "vitalis", "data", "etl");

const UNI_PATH = path.join(RUNTIME_DIR, "unified-rep.json.gz");
const BOER_PATH = path.join(ETL_DIR, "boericke-rep.json.gz");
const XREF_PATH = path.join(RUNTIME_DIR, "repertory-crossrefs.json.gz");
const PHIL_PATH = path.join(RUNTIME_DIR, "philosophy-corpus.json.gz");

function readGz(filePath) {
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString("utf8"));
}

function writeGz(filePath, data) {
  fs.writeFileSync(filePath, zlib.gzipSync(JSON.stringify(data), { level: 6 }));
}

function normalizePath(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function remapCrossrefs() {
  const uni = readGz(UNI_PATH);
  const xrefs = readGz(XREF_PATH);
  const boer = fs.existsSync(BOER_PATH) ? readGz(BOER_PATH) : { rubrics: [] };

  const uniById = new Map(uni.rubrics.map((r) => [r[0], r]));
  const uniByFullPath = new Map();
  for (const r of uni.rubrics) {
    const fp = normalizePath(r[4]);
    if (!uniByFullPath.has(fp)) uniByFullPath.set(fp, r);
  }
  const boerById = new Map((boer.rubrics || []).map((r) => [r[0], r]));

  const findUni = (boerR, fallbackPath) => {
    const fp = normalizePath(boerR ? boerR[4] : fallbackPath);
    const fpNoSee = fp.replace(/\(\s*see\s+[^)]+\)/gi, "").replace(/\s+/g, " ").trim();
    const strippedFirst = fp.includes(",") ? fp.split(",").slice(1).join(",").trim() : fp;
    const strippedNoSee = fpNoSee.includes(",")
      ? fpNoSee.split(",").slice(1).join(",").trim()
      : fpNoSee;
    return (
      uniByFullPath.get(fp) ||
      uniByFullPath.get(fpNoSee) ||
      uniByFullPath.get(strippedFirst) ||
      uniByFullPath.get(strippedNoSee) ||
      null
    );
  };

  const remapped = {};
  let total = 0;
  let resolved = 0;

  for (const [kStr, v] of Object.entries(xrefs.entries || {})) {
    total++;
    const rawSrcId = Number(kStr);
    const srcU = uniById.get(rawSrcId) || findUni(boerById.get(rawSrcId), "");
    const rawTgtId = Number(v.targetRubricId);
    const tgtU = uniById.get(rawTgtId) || findUni(boerById.get(rawTgtId), v.targetPath);

    if (srcU && tgtU) {
      resolved++;
      remapped[String(srcU[0])] = {
        label: v.label,
        targetRubricId: tgtU[0],
        targetChapterId: tgtU[3],
        targetPath: tgtU[4],
      };
    }
  }

  writeGz(XREF_PATH, { entries: remapped });
  console.log(
    `Remapped crossrefs: ${resolved}/${total} canonical unified-rep entries written to ${path.relative(WORK_DIR, XREF_PATH)}`
  );
}

function scrubPhilosophy() {
  const phil = readGz(PHIL_PATH);
  let updatedCount = 0;

  const entries = (phil.entries || []).map((entry) => {
    const next = { ...entry };
    if (next.id === "phil-1") {
      if (next.title !== "Foundational Methodology Preface") {
        next.title = "Foundational Methodology Preface";
        updatedCount++;
      }
      const cleanedContent = String(next.content || "")
        .replace(
          /^Pr\s+James\s+Tyler\s+KENT\s*\([^)]*\)[\s\S]*?(?="These lectures were delivered)/i,
          ""
        )
        .replace(/\s*Docteur\s+James\s+Tyler\s+Kent[\s\S]*$/i, "")
        .replace(/^"|"$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (cleanedContent !== next.content) {
        next.content = cleanedContent;
        updatedCount++;
      }
    } else if (typeof next.id === "string" && next.id.startsWith("nash-ref-")) {
      const nextTitle = String(next.title || "")
        .replace(/Nash\s+Remedy\s+Grouping/gi, "Clinical Remedy Grouping")
        .replace(/Nash\s+Therapeutic\s+Index/gi, "Therapeutic Key Index");
      if (nextTitle !== next.title) {
        next.title = nextTitle;
        updatedCount++;
      }
    }
    return next;
  });

  writeGz(PHIL_PATH, { entries });
  console.log(
    `Scrubbed philosophy-corpus (${entries.length} entries, ${updatedCount} fields neutralized) -> ${path.relative(WORK_DIR, PHIL_PATH)}`
  );
}

remapCrossrefs();
scrubPhilosophy();
