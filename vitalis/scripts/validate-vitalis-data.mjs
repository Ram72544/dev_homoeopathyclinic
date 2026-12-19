import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK_DIR = process.cwd();
const pdfjsPath = path.join(WORK_DIR, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs');
const pdfjs = await import(pathToFileURL(pdfjsPath).href);

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    failures++;
  } else {
    console.log('PASS:', msg);
  }
}

// 1. Validate unified PDF
const pdfBytes = new Uint8Array(fs.readFileSync('public/books/boericke-materia-medica-repertory.pdf'));
const doc = await pdfjs.getDocument({ data: pdfBytes, verbosity: 0 }).promise;
const outline = await doc.getOutline();
assert(doc.numPages === 505, `Unified PDF page count is ${doc.numPages} (expected 505)`);
assert(Array.isArray(outline) && outline.length === 5, `PDF Outline top-level sections=${outline?.length}`);

let fullPdfText = '';
let justiciaHeadCount = 0;
let part1EndPage = 0;
for (let p = 1; p <= doc.numPages; p++) {
  const pg = await doc.getPage(p);
  const tc = await pg.getTextContent();
  const txt = tc.items.map((i) => i.str).join(' ');
  fullPdfText += '\n' + txt;
  if (txt.includes('ALPHABETICAL INDEX TO MATERIA MEDICA REMEDIES')) part1EndPage = p;
  if (p >= 4 && p < 294 && txt.includes('JUSTICIA ADHATODA')) {
    justiciaHeadCount += (txt.match(/JUSTICIA ADHATODA/g) || []).length;
  }
}

assert(part1EndPage === 294, `Alphabetical Index starts at p.${part1EndPage}`);
assert(justiciaHeadCount === 2, `JUSTICIA ADHATODA mentions in Part I body=${justiciaHeadCount} (1 heading + 1 parenthetical synonym; duplicated entry removed)`);

const badPdfPatterns = [
  /dyspn a/i, /diarrh a/i, /leucorrh a/i, /gonorrh al/i, /\bdema\b/, /\bnanthe\b/i, /\bstrus\b/,
  /hom opath/i, />From\b/, /Next >>>>>/, /\bAmbergis\b/, /\bAndalasite\b/, /\bPictrate\b/,
  /\bCloride of Potassium\b/, /\bLOLEUM TEMULENTUM\b/, /\bXANTOXYLUM\b/, /\bhperchlorhydria\b/,
  /\bThe does is important\b/, /\bFrequent desire tu urinate\b/,
];
for (const re of badPdfPatterns) {
  const m = fullPdfText.match(re);
  assert(!m, `Unified PDF has 0 matches for ${re} (found: ${m?.[0] || 0})`);
}

// 2. Validate boericke-mm.json.gz
const mm = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/boericke-mm.json.gz')).toString('utf8'));
assert(mm.chapters.length === 688, `boericke-mm.json.gz chapters count=${mm.chapters.length}`);
const mmIds = new Set(mm.chapters.map((c) => c.remedyId));
const mmHeads = new Set(mm.chapters.map((c) => c.heading));
assert(mmIds.size === 688, `boericke-mm.json.gz unique remedyIds=${mmIds.size}`);
assert(mmHeads.size === 688, `boericke-mm.json.gz unique headings=${mmHeads.size}`);
assert(!mmHeads.has('None'), `boericke-mm.json.gz has no 'None' chapter`);

// 3. Validate vitalis-normalized.json.gz
const norm = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/etl/vitalis-normalized.json.gz')).toString('utf8'));
const mPk = new Set(norm.medicines.map((m) => m.remedy_id));
const mAbbr = new Set(norm.medicines.map((m) => m.standard_abbreviation.toLowerCase()));
const mLat = new Set(norm.medicines.map((m) => m.latin_name.toLowerCase()));
assert(mPk.size === norm.medicines.length, `Normalized medicines unique PKs=${mPk.size}/${norm.medicines.length}`);
assert(mAbbr.size === norm.medicines.length, `Normalized medicines unique abbrevs=${mAbbr.size}/${norm.medicines.length}`);
assert(mLat.size === norm.medicines.length, `Normalized medicines unique latin_names=${mLat.size}/${norm.medicines.length}`);

const rPk = new Set(norm.rubrics.map((r) => r.rubric_id));
const rPath = new Set(norm.rubrics.map((r) => r.full_path.toLowerCase()));
assert(rPk.size === norm.rubrics.length, `Normalized rubrics unique PKs=${rPk.size}/${norm.rubrics.length}`);
assert(rPath.size === norm.rubrics.length, `Normalized rubrics unique full_paths=${rPath.size}/${norm.rubrics.length}`);

const mapPk = new Set();
let fkErrors = 0;
for (const m of norm.rubric_remedy_mappings) {
  if (mapPk.has(m.mapping_id)) fkErrors++;
  mapPk.add(m.mapping_id);
  if (!rPk.has(m.rubric_id) || !mPk.has(m.remedy_id)) fkErrors++;
}
assert(fkErrors === 0 && mapPk.size === norm.rubric_remedy_mappings.length, `Normalized mappings unique & FK-valid (${mapPk.size} rows, errors=${fkErrors})`);
const aliasSet = new Set(norm.remedy_aliases.map((a) => (a.alias_abbreviation || '').toLowerCase()));
const kentSamples = ['poth.', 'rad.', 'tann.', 'lact-ac.', 'carb-s.', 'arg-c.', 'cocc-s.', 'ir-fœ.', 'sol-t-æ.'].every((k) => aliasSet.has(k));
const aurMnCanon = norm.medicines.find((m) => (m.standard_abbreviation || '').toLowerCase() === 'aur-m-n.');
assert(
  Boolean(aurMnCanon) && /Aurum Muriaticum Natronatum/i.test(aurMnCanon.latin_name) && !aliasSet.has('aur-m-n.'),
  `Compound salt safeguard: Aur-m-n. canonical=${aurMnCanon?.latin_name}, aliasCollision=${aliasSet.has('aur-m-n.')}`
);
assert(
  Array.isArray(norm.remedy_aliases) &&
    norm.remedy_aliases.length >= 3350 &&
    aliasSet.size === norm.remedy_aliases.length &&
    kentSamples,
  `Normalized remedy_aliases unique count=${aliasSet.size}/${norm.remedy_aliases?.length}, kentSamples=${kentSamples}`
);
const studyBooksSrc = fs.readFileSync('vitalis/lib/study-books.ts', 'utf8');
assert(
  studyBooksSrc.includes('kent-repertory') &&
    studyBooksSrc.includes('How to Study the Repertory') &&
    studyBooksSrc.includes('How to Use the Repertory') &&
    studyBooksSrc.includes('Repertorising') &&
    studyBooksSrc.includes('The Grading of Symptoms') &&
    studyBooksSrc.includes('Eliminating'),
  'Study Material kent-repertory description includes all 5 practical guides'
);
const periodicCount = norm.medicines.filter((m) => Boolean(m.periodic_metadata?.series_row)).length;
assert(periodicCount >= 300, `Normalized periodic_metadata enriched minerals=${periodicCount}`);

// 4. Validate reference-books/ preservation
assert(fs.existsSync('reference-books/boericke-materia-medica-repertory.original.pdf'), 'Original workspace PDF preserved in reference-books/');
assert(fs.existsSync('reference-books/Boericke_Materia_Medica.celtic-boar.pdf'), 'Attached Celtic Boar PDF preserved in reference-books/');
assert(fs.existsSync('reference-books/boericke-mm.original.json.gz'), 'Original boericke-mm.json.gz preserved in reference-books/');

// 5. Validate study-mm.json.gz, boericke-rep.json.gz, and remedy-taxonomy.json.gz
const studyMm = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/study-mm.json.gz')).toString('utf8'));
for (const book of ['allen', 'kent', 'nash']) {
  const arr = studyMm[book] || [];
  const uniqIds = new Set(arr.map((c) => c.remedyId));
  assert(arr.length >= 170 && uniqIds.size === arr.length, `study-mm ${book} has ${arr.length} unique chapters (uniqIds=${uniqIds.size})`);
}
const boerickeRep = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/etl/boericke-rep.json.gz')).toString('utf8'));
assert(boerickeRep.chapters.length === 25, `boericke-rep chapters count=${boerickeRep.chapters.length} (expected 25)`);
assert(boerickeRep.rubrics.length > 7000, `boericke-rep rubrics count=${boerickeRep.rubrics.length}`);
let boerickeG2 = 0;
for (const arr of Object.values(boerickeRep.rr)) {
  for (let i = 1; i < arr.length; i += 2) if (arr[i] >= 2) boerickeG2++;
}
assert(boerickeG2 >= 10000, `boericke-rep authentic Grade-2 italic entries=${boerickeG2}`);

const tax = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/remedy-taxonomy.json.gz')).toString('utf8'));
const badTaxFamilies = Object.entries(tax.entries || {}).filter(([, entry]) => {
  const fam = entry?.family;
  return typeof fam === 'string' && (/^\(/.test(fam.trim()) || fam.trim().length < 3);
});
assert(
  Object.keys(tax.entries || {}).length >= 1000 && badTaxFamilies.length === 0,
  `remedy-taxonomy classified remedies=${Object.keys(tax.entries || {}).length}, malformedFamilies=${badTaxFamilies.length}`
);

// 6. Validate Tier 1 enrichment datasets + Tier 2/3 public-domain additions
const allenRep = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/etl/allen-rep.json.gz')).toString('utf8'));
assert(allenRep.chapters.length >= 30 && allenRep.rubrics.length >= 2000, `allen-rep chapters=${allenRep.chapters.length}, rubrics=${allenRep.rubrics.length}`);

const bogerRep = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/etl/boger-rep.json.gz')).toString('utf8'));
const bogerIds = new Set(bogerRep.rubrics.map((r) => r[0]));
const bogerPaths = new Set(bogerRep.rubrics.map((r) => `${r[3]}::${r[4].toLowerCase()}`));
let bogerG3 = 0;
let bogerG2 = 0;
let bogerG1 = 0;
for (const arr of Object.values(bogerRep.rr)) {
  for (let i = 1; i < arr.length; i += 2) {
    if (arr[i] === 3) bogerG3++;
    else if (arr[i] === 2) bogerG2++;
    else bogerG1++;
  }
}
assert(
  bogerRep.chapters.length >= 70 &&
    bogerRep.rubrics.length >= 10000 &&
    bogerIds.size === bogerRep.rubrics.length &&
    bogerPaths.size === bogerRep.rubrics.length &&
    bogerG3 >= 1000 &&
    bogerG2 >= 5000,
  `boger-rep chapters=${bogerRep.chapters.length}, uniqueRubrics=${bogerRep.rubrics.length}, G3=${bogerG3}, G2=${bogerG2}, G1=${bogerG1}`
);

const classicalMm = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/classical-mm.json.gz')).toString('utf8'));
for (const [book, minCount] of [
  ['hahnemann', 70],
  ['boger', 250],
  ['clarke', 800],
  ['hering', 150],
  ['farrington', 100],
]) {
  const arr = classicalMm[book] || [];
  const uniq = new Set(arr.map((c) => c.remedyId));
  assert(arr.length >= minCount && uniq.size === arr.length, `classical-mm ${book}=${arr.length} unique chapters`);
}

const phil = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/philosophy-corpus.json.gz')).toString('utf8'));
const philEntries = phil.entries || [];
const prescriberCount = philEntries.filter((e) => e.book === 'clarke-prescriber').length;
const philIds = new Set(philEntries.map((e) => e.id));
const philBookTitles = new Set(philEntries.map((e) => `${e.book}|${e.title}`));
const orgSuffixDups = philEntries.filter((e) => /^org-\d+-(?:6th|\d+)$/.test(e.id));
const guideIds = [
  'methodology-how-to-study',
  'methodology-how-to-use',
  'methodology-repertorising',
  'methodology-grading-of-symptoms',
  'methodology-eliminating-symptoms',
];
const missingGuides = guideIds.filter((id) => !philIds.has(id));
const philLeakEntries = philEntries.filter(
  (e) =>
    /James\s+Tyler\s+Kent/i.test(e.title || '') ||
    /James\s+Tyler\s+Kent/i.test(e.content || '') ||
    /Nash\s+Remedy\s+Grouping/i.test(e.title || '') ||
    /Nash\s+Remedy\s+Grouping/i.test(e.content || '')
);
const guideLeaks = philEntries
  .filter((e) => guideIds.includes(e.id))
  .filter(
    (e) =>
      e.book !== 'repertory-methodology' ||
      /homeoint\.org|m[eé]di-?t|By\s+Margaret\s+Tyler|P\s*a\s*g\s*e\s*\||rep-guide|Kent[’']s\s+Repertory/i.test(
        e.content || ''
      )
  );
assert(
  Array.isArray(phil.entries) &&
    philEntries.length >= 625 &&
    prescriberCount >= 250 &&
    philIds.size === philEntries.length &&
    philBookTitles.size === philEntries.length &&
    orgSuffixDups.length === 0 &&
    ['org-292', 'org-293', 'org-294'].every((id) => philIds.has(id)) &&
    missingGuides.length === 0 &&
    guideLeaks.length === 0 &&
    philLeakEntries.length === 0,
  `philosophy-corpus entries=${philEntries.length} (uniqIds=${philIds.size}, uniqTitles=${philBookTitles.size}, orgDups=${orgSuffixDups.length}, clarke-prescriber=${prescriberCount}, missingGuides=${missingGuides.length}, guideLeaks=${guideLeaks.length}, philLeaks=${philLeakEntries.length})`
);
const rels = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/remedy-relations.json.gz')).toString('utf8'));
assert(Object.keys(rels.entries || {}).length >= 350, `remedy-relations remedies=${Object.keys(rels.entries || {}).length}`);
const xrefs = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/repertory-crossrefs.json.gz')).toString('utf8'));
assert(Object.keys(xrefs.entries || {}).length >= 500, `repertory-crossrefs resolved=${Object.keys(xrefs.entries || {}).length}`);

// 7. Validate v2.0 4-Pillar Unified Repertory, Synonyms, Provings & SQL DDL
const repPub = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/etl/repertory-publicum.json.gz')).toString('utf8'));
let repPubDupLinks = 0;
for (const arr of Object.values(repPub.rr || {})) {
  const seen = new Set();
  for (let i = 0; i < arr.length; i += 2) {
    if (seen.has(arr[i])) repPubDupLinks++;
    seen.add(arr[i]);
  }
}
assert(repPubDupLinks === 0, `repertory-publicum duplicate links=${repPubDupLinks}`);

const uni = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/unified-rep.json.gz')).toString('utf8'));
let uniG4 = 0;
let uniDupLinks = 0;
const uniChapPaths = new Set(uni.rubrics.map((r) => `${r[3]}::${r[4].toLowerCase().replace(/\s+/g, ' ').trim()}`));
const uniUnclosedDummy = uni.rubrics.filter((r) => /\((See|Compare|Compare with|Includes|See also) [^)]*$/i.test(String(r[4] || '')));
for (const arr of Object.values(uni.rr)) {
  const seen = new Set();
  for (let i = 0; i < arr.length; i += 2) {
    if (seen.has(arr[i])) uniDupLinks++;
    seen.add(arr[i]);
    if (arr[i + 1] === 4) uniG4++;
  }
}
assert(
  uni.chapters.length === 37 &&
    uni.rubrics.length >= 150000 &&
    uniChapPaths.size === uni.rubrics.length &&
    uniDupLinks === 0 &&
    uniUnclosedDummy.length === 0 &&
    uniG4 >= 1000,
  `unified-rep chapters=${uni.chapters.length}, rubrics=${uni.rubrics.length}, uniqChapPaths=${uniChapPaths.size}, dupLinks=${uniDupLinks}, unclosedDummy=${uniUnclosedDummy.length}, G4=${uniG4}`
);

const uniRubricIds = new Set(uni.rubrics.map((r) => r[0]));
const xrefEntries = Object.entries(xrefs.entries || {});
let xrefCanonicalResolved = 0;
let xrefRepertoryIdLeaks = 0;
for (const [srcId, xref] of xrefEntries) {
  if (xref && Object.prototype.hasOwnProperty.call(xref, 'repertoryId')) {
    xrefRepertoryIdLeaks++;
  }
  if (uniRubricIds.has(Number(srcId)) && uniRubricIds.has(Number(xref?.targetRubricId))) {
    xrefCanonicalResolved++;
  }
}
const xrefResolutionPct = xrefEntries.length > 0 ? (xrefCanonicalResolved / xrefEntries.length) * 100 : 0;
assert(
  xrefResolutionPct > 90 && xrefRepertoryIdLeaks === 0,
  `repertory-crossrefs canonical resolution=${xrefCanonicalResolved}/${xrefEntries.length} (${xrefResolutionPct.toFixed(1)}% > 90%), repertoryIdLeaks=${xrefRepertoryIdLeaks}`
);

const syn = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/clinical-synonyms.json.gz')).toString('utf8'));
assert(Object.keys(syn.tokenSynonyms || {}).length >= 50, `clinical-synonyms terms=${Object.keys(syn.tokenSynonyms || {}).length}`);

const seeds = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/runtime/lexicon-seeds.json.gz')).toString('utf8'));
assert(
  Array.isArray(seeds.entries) &&
    seeds.entries.length >= 10000 &&
    Array.isArray(seeds.twoWordRemedies) &&
    seeds.twoWordRemedies.length >= 1500 &&
    Array.isArray(seeds.clinicalProfileRemedyIds) &&
    seeds.clinicalProfileRemedyIds.length >= 1000 &&
    Number(seeds.therapeuticGuideCount) >= 625,
  `lexicon-seeds entries=${seeds.entries?.length}, twoWordRemedies=${seeds.twoWordRemedies?.length}, clinicalProfileIds=${seeds.clinicalProfileRemedyIds?.length}, guides=${seeds.therapeuticGuideCount}`
);

const prov = JSON.parse(zlib.gunzipSync(fs.readFileSync('vitalis/data/etl/provings-registry.json.gz')).toString('utf8'));
assert(prov.ahpTitleCount >= 400 && prov.provingsIndexedCount >= 150, `provings-registry ahp=${prov.ahpTitleCount}, provings=${prov.provingsIndexedCount}`);

const golden = JSON.parse(fs.readFileSync('vitalis/data/etl/vitalis-golden-sample.json', 'utf8'));
assert(golden.medicines?.length === 5 && golden.rubrics?.length === 5, `vitalis-golden-sample medicines=${golden.medicines?.length}, rubrics=${golden.rubrics?.length}`);
assert(fs.existsSync('vitalis/sql/vitalis_v2_schema.sql'), 'PostgreSQL pgvector DDL schema vitalis/sql/vitalis_v2_schema.sql exists');

if (failures > 0) {
  console.error(`\nTotal failures: ${failures}`);
  process.exit(1);
}
console.log('\nALL VALIDATION CHECKS PASSED!');
