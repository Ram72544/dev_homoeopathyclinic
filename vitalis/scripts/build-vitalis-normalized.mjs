import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK_DIR = process.cwd();
const REP_GZ = path.join(WORK_DIR, 'vitalis/data/etl/repertory-publicum.json.gz');
const MM_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/boericke-mm.json.gz');
const BOERICKE_PDF = path.join(WORK_DIR, 'public/books/boericke-materia-medica-repertory.pdf');
const OUT_GZ = path.join(WORK_DIR, 'vitalis/data/etl/vitalis-normalized.json.gz');

const pdfjsPath = path.join(WORK_DIR, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs');
const pdfjs = await import(pathToFileURL(pdfjsPath).href);

const rep = JSON.parse(zlib.gunzipSync(fs.readFileSync(REP_GZ)).toString('utf8'));
const mm = JSON.parse(zlib.gunzipSync(fs.readFileSync(MM_GZ)).toString('utf8'));

function parseAltNames(rawAlt) {
  if (!rawAlt) return [];
  const t = rawAlt.trim();
  if (t.startsWith('{') && t.endsWith('}')) {
    return [...new Set(
      t.slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
        .filter(Boolean)
    )];
  }
  return t ? [t] : [];
}

function makeRemedyPk(id, abbrev) {
  const slug = abbrev.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `REM_${id}_${slug}`;
}

// 1. Build deduplicated `medicines` table from Repertorium Publicum + Boericke MM common names
const mmByRepId = new Map(mm.chapters.map((c) => [c.remedyId, c]));
const medicines = [];
const seenRemId = new Set();
const seenAbbrev = new Set();
const seenLatin = new Set();
const repIdToPk = new Map();
const abbrevLowerToPk = new Map();
const nameLowerToPk = new Map();

for (const r of rep.remedies) {
  const pk = makeRemedyPk(r.id, r.abbrev);
  const latin = r.name.trim();
  const abbrev = r.abbrev.trim();
  if (seenRemId.has(pk) || seenAbbrev.has(abbrev.toLowerCase()) || seenLatin.has(latin.toLowerCase())) {
    throw new Error(`Duplicate canonical medicine encountered: ${pk} / ${abbrev} / ${latin}`);
  }
  seenRemId.add(pk);
  seenAbbrev.add(abbrev.toLowerCase());
  seenLatin.add(latin.toLowerCase());
  repIdToPk.set(r.id, pk);
  abbrevLowerToPk.set(abbrev.toLowerCase(), pk);
  abbrevLowerToPk.set(abbrev.replace(/\.$/, '').toLowerCase(), pk);
  nameLowerToPk.set(latin.toLowerCase(), pk);

  const commons = parseAltNames(r.alt);
  const mmCh = mmByRepId.get(r.id);
  const verifiedSources = ['Repertorium Publicum (OOREP Kent, GPL v3)'];
  if (mmCh) {
    verifiedSources.push('Boericke Materia Medica (9th Ed., Unified)');
    // Extract first line / common subtitle from intro section if distinct
    const intro = mmCh.sections[0]?.content || '';
    const mSub = intro.match(/^([A-Z][a-zA-Z\s,'\-]{2,45}?)(?=\s*\(|\s+[A-Z])/);
    if (mSub && mSub[1] && !latin.toLowerCase().includes(mSub[1].trim().toLowerCase())) {
      const candidate = mSub[1].trim();
      if (candidate.length >= 3 && candidate.length <= 40 && !commons.includes(candidate)) {
        commons.push(candidate);
      }
    }
  }

  for (const cn of commons) {
    if (!nameLowerToPk.has(cn.toLowerCase())) {
      nameLowerToPk.set(cn.toLowerCase(), pk);
    }
  }

  medicines.push({
    remedy_id: pk,
    internal_id: r.id,
    standard_abbreviation: abbrev,
    latin_name: latin,
    common_names: [...new Set(commons)],
    kingdom_source: null, // Not invented from memory; external pharmacopoeia table not present
    pharmacopoeia_status: 'UNVERIFIED_EXTERNAL', // HPUS/GHP/HPI registry not available locally
    verified_sources: verifiedSources,
  });
}

// 2. Build deduplicated `rubrics` and `rubric_remedy_mappings` from Repertorium Publicum
const repChapterById = new Map(rep.chapters.map((c) => [c.id, c.name]));
const rubrics = [];
const rubricKeyToId = new Map(); // normalized "CHAPTER > FULL_PATH" -> rubric_id
const rubricIdMap = new Map(); // numeric tuple id -> canonical rubric_id

for (const tuple of rep.rubrics) {
  const [id, motherId, , chapterId, fullpath] = tuple;
  const chapter = (repChapterById.get(chapterId) || 'UNKNOWN').toUpperCase();
  const formattedPath = fullpath
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' > ');
  const fullPathStr = `${chapter} > ${formattedPath}`;
  const dedupKey = fullPathStr.toLowerCase();
  if (rubricKeyToId.has(dedupKey)) continue;

  const rubricId = `RUB_KENT_${id}`;
  rubricKeyToId.set(dedupKey, rubricId);
  rubricIdMap.set(id, rubricId);
  rubrics.push({
    rubric_id: rubricId,
    chapter,
    full_path: fullPathStr,
    parent_rubric_id: motherId > 0 ? (rubricIdMap.get(motherId) || `RUB_KENT_${motherId}`) : null,
    cross_references: [],
    verification_source: 'Repertorium Publicum (OOREP Kent, GPL v3)',
  });
}

const rubricRemedyMappings = [];
const seenMappings = new Set();

for (const [rawRubId, arr] of Object.entries(rep.rr)) {
  const rubId = rubricIdMap.get(Number(rawRubId));
  if (!rubId) continue;
  for (let i = 0; i < arr.length; i += 2) {
    const remPk = repIdToPk.get(arr[i]);
    const grade = arr[i + 1];
    if (!remPk) continue;
    const mappingId = `${rubId}::${remPk}`;
    if (seenMappings.has(mappingId)) continue;
    seenMappings.add(mappingId);
    rubricRemedyMappings.push({
      mapping_id: mappingId,
      rubric_id: rubId,
      remedy_id: remPk,
      grade,
      verification_source: 'Repertorium Publicum (OOREP Kent, GPL v3)',
    });
  }
}

// 3. Also extract Oscar E. Boericke Clinical Repertory rubrics cleanly from rebuilt PDF (pp. 301..end)
console.log('Extracting Oscar Boericke Clinical Repertory rubrics from unified PDF...');
const pdfData = new Uint8Array(fs.readFileSync(BOERICKE_PDF));
const pdfDoc = await pdfjs.getDocument({ data: pdfData, useSystemFonts: true, disableFontFace: true, verbosity: 0 }).promise;

let boerickeRepStart = null;
for (let p = 1; p <= pdfDoc.numPages; p++) {
  const pg = await pdfDoc.getPage(p);
  const tc = await pg.getTextContent();
  const str = tc.items.map((i) => i.str).join(' ');
  if (str.includes('PART II -- CLINICAL REPERTORY')) {
    boerickeRepStart = p + 1; // Chapter MIND starts next page
    break;
  }
}

let boerickeRubricsAdded = 0;
let boerickeMappingsAdded = 0;
let currentChapter = '';
let currentSubheading = '';

if (boerickeRepStart) {
  for (let p = boerickeRepStart; p <= pdfDoc.numPages; p++) {
    const pg = await pdfDoc.getPage(p);
    const tc = await pg.getTextContent();
    let lastY = null;
    const parts = [];
    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) parts.push('\n');
      else if (parts.length > 0 && parts[parts.length - 1] !== '\n' && !parts[parts.length - 1].endsWith(' ') && !item.str.startsWith(' ')) parts.push(' ');
      parts.push(item.str);
      lastY = y;
    }
    const lines = parts.join('').split('\n').map((s) => s.trim()).filter(Boolean);
    for (const l of lines) {
      if (l.startsWith("Boericke's New Manual") || l.startsWith('Part II -- Repertory:') || /^Page \d+$/.test(l)) continue;
      if (/^(MIND|HEAD|EYES|EARS|NOSE|FACE|MOUTH|TONGUE|TASTE|GUMS|TEETH|THROAT|STOMACH|ABDOMEN|URINARY SYSTEM|MALE SEXUAL SYSTEM|FEMALE SEXUAL SYSTEM|CIRCULATORY SYSTEM|LOCOMOTOR SYSTEM|RESPIRATORY SYSTEM|SKIN|FEVER|NERVOUS SYSTEM|GENERALITIES|MODALITIES)$/.test(l)) {
        currentChapter = l;
        currentSubheading = '';
        continue;
      }
      if (/^[A-Z][A-Z0-9\s,\-\(\)\*&\/\.'\[\]]{2,}$/.test(l) && !l.includes('--')) {
        currentSubheading = l.replace(/\s*\*\s*/g, ' / ');
        continue;
      }
      const sepIdx = l.indexOf(' -- ');
      if (sepIdx > 0 && currentChapter) {
        const rubricText = l.slice(0, sepIdx).trim();
        const remListStr = l.slice(sepIdx + 4).trim();
        const fullPathStr = currentSubheading
          ? `${currentChapter} > ${currentSubheading} > ${rubricText}`
          : `${currentChapter} > ${rubricText}`;
        const dedupKey = fullPathStr.toLowerCase();
        let rubId = rubricKeyToId.get(dedupKey);
        if (!rubId) {
          boerickeRubricsAdded += 1;
          rubId = `RUB_BOERICKE_${boerickeRubricsAdded}`;
          rubricKeyToId.set(dedupKey, rubId);
          rubrics.push({
            rubric_id: rubId,
            chapter: currentChapter,
            full_path: fullPathStr,
            parent_rubric_id: null,
            cross_references: [],
            verification_source: 'Boericke Clinical Repertory (9th Ed., Public Domain)',
          });
        }
        // Parse comma-separated remedies where unambiguously matched
        for (const token of remListStr.split(',')) {
          const cleanTok = token.replace(/\.$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
          if (!cleanTok) continue;
          const matchedPk = abbrevLowerToPk.get(cleanTok);
          if (matchedPk) {
            const mappingId = `${rubId}::${matchedPk}`;
            if (!seenMappings.has(mappingId)) {
              seenMappings.add(mappingId);
              boerickeMappingsAdded += 1;
              rubricRemedyMappings.push({
                mapping_id: mappingId,
                rubric_id: rubId,
                remedy_id: matchedPk,
                grade: 1, // Plain verified presence from Boericke PDF text (italics not preserved cleanly in scraped source)
                verification_source: 'Boericke Clinical Repertory (9th Ed., Public Domain)',
              });
            }
          }
        }
      }
    }
  }
}

// 4. Index all 6 Study Material PDFs (unique metadata & page counts, zero duplicates)
const studyBooksDir = path.join(WORK_DIR, 'public/books');
const studyMaterialInventory = [];
for (const file of fs.readdirSync(studyBooksDir).filter((f) => f.endsWith('.pdf')).sort()) {
  const fPath = path.join(studyBooksDir, file);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(fPath)), verbosity: 0 }).promise;
  studyMaterialInventory.push({
    file: `public/books/${file}`,
    pages: doc.numPages,
    sizeBytes: fs.statSync(fPath).size,
  });
}

const payload = {
  schema_version: 'vitalis-1.0',
  generated_at: new Date().toISOString(),
  verification_note: 'Built exclusively from verified workspace Study Material PDFs, Repertorium Publicum (OOREP GPL v3), and attached Boericke 9th Ed. PDF. External proprietary Synthesis/RadarOpus/OpusGO/HPUS benchmarks are intentionally unpopulated (null / UNVERIFIED_EXTERNAL) rather than guessed.',
  stats: {
    medicines_count: medicines.length,
    rubrics_count: rubrics.length,
    boericke_repertory_rubrics_added: boerickeRubricsAdded,
    mappings_count: rubricRemedyMappings.length,
    boericke_repertory_mappings_added: boerickeMappingsAdded,
    boericke_mm_chapters_count: mm.chapters.length,
    study_material_pdfs_count: studyMaterialInventory.length,
  },
  study_material_pdfs: studyMaterialInventory,
  medicines,
  rubrics,
  rubric_remedy_mappings: rubricRemedyMappings,
};

fs.writeFileSync(OUT_GZ, zlib.gzipSync(JSON.stringify(payload), { level: 6 }));
console.log(`Saved ${OUT_GZ} (${(fs.statSync(OUT_GZ).size / 1048576).toFixed(2)} MB)`);
console.log('Stats:', JSON.stringify(payload.stats, null, 2));
