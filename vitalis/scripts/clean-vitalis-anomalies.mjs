import fs from 'node:fs';
import zlib from 'node:zlib';

function writeGzipJson(filePath, data) {
  const json = JSON.stringify(data);
  const gz = zlib.gzipSync(json, { level: 9 });
  fs.writeFileSync(filePath, gz);
}

// 1. Clean malformed family entries in remedy-taxonomy.json.gz (e.g. remedy 519 Glonoinum "(NO")
const taxPath = 'vitalis/data/runtime/remedy-taxonomy.json.gz';
const tax = JSON.parse(zlib.gunzipSync(fs.readFileSync(taxPath)).toString('utf8'));
let cleanedTaxCount = 0;

for (const [id, entry] of Object.entries(tax.entries || {})) {
  if (!entry || typeof entry !== 'object') continue;
  const fam = entry.family;
  if (typeof fam === 'string' && (/^\(/.test(fam.trim()) || fam.trim().length < 3)) {
    if (id === '519') {
      // Glonoinum (Nitroglycerinum) — chemical nitrate compound, misparsed from "(N.O."
      tax.entries[id] = {
        ...entry,
        kingdom: 'Mineral',
        subkingdom: 'Minerals & Salts',
        family: 'Chemical / Mineral / Aqua',
        botanicalFamilyApg4: null,
        zoologicalFamily: null,
        source: 'Pharmacopoeial Mineral/Chemical Group',
      };
    } else {
      tax.entries[id] = {
        ...entry,
        family: null,
      };
    }
    cleanedTaxCount++;
  }
}

if (cleanedTaxCount > 0) {
  writeGzipJson(taxPath, tax);
}
console.log(`Cleaned malformed taxonomy entries: ${cleanedTaxCount}`);

// 2. Collapse unclosed parenthetical comma-split dummy rubrics in unified-rep.json.gz
const uniPath = 'vitalis/data/runtime/unified-rep.json.gz';
const uni = JSON.parse(zlib.gunzipSync(fs.readFileSync(uniPath)).toString('utf8'));

const UNCLOSED_CROSSREF_RE = /\((See|Compare|Compare with|Includes|See also) [^)]*$/i;
const byId = new Map();
for (const r of uni.rubrics) {
  byId.set(r[0], r);
}

const removedIds = new Set();
for (const r of uni.rubrics) {
  const fullPath = String(r[4] || '');
  const links = uni.rr?.[String(r[0])];
  if (UNCLOSED_CROSSREF_RE.test(fullPath) && (!Array.isArray(links) || links.length === 0)) {
    removedIds.add(r[0]);
  }
}

let reparentedCount = 0;
let spaceDotCleaned = 0;
const surviving = [];

// Pre-compute existing chap::fullPath keys for non-removed rubrics to avoid any path collision on punctuation cleanup
const occupiedKeys = new Set();
for (const r of uni.rubrics) {
  if (removedIds.has(r[0])) continue;
  occupiedKeys.add(`${r[3]}::${String(r[4] || '').toLowerCase().replace(/\s+/g, ' ').trim()}`);
}

for (const r of uni.rubrics) {
  if (removedIds.has(r[0])) continue;

  const updated = [...r];
  let parentId = updated[1];

  if (removedIds.has(parentId)) {
    while (parentId !== 0 && removedIds.has(parentId)) {
      const parentRow = byId.get(parentId);
      parentId = parentRow ? parentRow[1] : 0;
    }
    updated[1] = parentId;

    const fullPath = String(updated[4] || '');
    const ancRow = parentId !== 0 ? byId.get(parentId) : null;
    if (ancRow && fullPath.startsWith(`${ancRow[4]}, `)) {
      updated[5] = fullPath.slice(String(ancRow[4]).length + 2);
    } else if (ancRow === null) {
      updated[5] = fullPath;
    }
    reparentedCount++;
  }

  // Normalize stray space before `.)` (e.g. "(See Ear .)" -> "(See Ear.)") when collision-free
  const oldFull = String(updated[4] || '');
  const newFull = oldFull.replace(/\s+\.\)/g, '.)');
  if (newFull !== oldFull) {
    const oldKey = `${updated[3]}::${oldFull.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    const newKey = `${updated[3]}::${newFull.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    if (!occupiedKeys.has(newKey)) {
      occupiedKeys.delete(oldKey);
      occupiedKeys.add(newKey);
      updated[4] = newFull;
      updated[5] = String(updated[5] || '').replace(/\s+\.\)/g, '.)');
      spaceDotCleaned++;
    }
  }

  surviving.push(updated);
}

// Recompute hasChildren cleanly after re-parenting
const parentSet = new Set();
for (const r of surviving) {
  if (r[1] !== 0) parentSet.add(r[1]);
}
for (const r of surviving) {
  r[2] = parentSet.has(r[0]) ? 1 : 0;
}

if (removedIds.size > 0 || reparentedCount > 0 || spaceDotCleaned > 0) {
  uni.rubrics = surviving;
  for (const rid of removedIds) {
    if (uni.rr && Object.prototype.hasOwnProperty.call(uni.rr, String(rid))) {
      delete uni.rr[String(rid)];
    }
  }
  writeGzipJson(uniPath, uni);
}

console.log(
  `Unified repertory cleanup: removedDummy=${removedIds.size}, reparented=${reparentedCount}, spaceDotCleaned=${spaceDotCleaned}, remaining=${surviving.length}`
);
