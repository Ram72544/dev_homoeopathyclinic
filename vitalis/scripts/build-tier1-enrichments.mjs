import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK_DIR = process.cwd();
const REP_GZ = path.join(WORK_DIR, 'vitalis/data/etl/repertory-publicum.json.gz');
const BOERICKE_REP_GZ = path.join(WORK_DIR, 'vitalis/data/etl/boericke-rep.json.gz');
const MM_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/boericke-mm.json.gz');
const STUDY_MM_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/study-mm.json.gz');
const TAX_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/remedy-taxonomy.json.gz');

const ALLEN_PDF = path.join(WORK_DIR, 'public/books/allens-keynotes.pdf');
const ORGANON_PDF = path.join(WORK_DIR, 'public/books/organon-of-medicine.pdf');
const KENT_PHIL_PDF = path.join(WORK_DIR, 'public/books/kent-homoeopathic-philosophy.pdf');
const NASH_PDF = path.join(WORK_DIR, 'public/books/nash-leaders-therapeutics.pdf');

const OUT_ALLEN_REP = path.join(WORK_DIR, 'vitalis/data/etl/allen-rep.json.gz');
const OUT_PHILOSOPHY = path.join(WORK_DIR, 'vitalis/data/runtime/philosophy-corpus.json.gz');
const OUT_RELATIONS = path.join(WORK_DIR, 'vitalis/data/runtime/remedy-relations.json.gz');
const OUT_CROSSREFS = path.join(WORK_DIR, 'vitalis/data/runtime/repertory-crossrefs.json.gz');

const pdfjsPath = path.join(WORK_DIR, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs');
const pdfjs = await import(pathToFileURL(pdfjsPath).href);

const rep = JSON.parse(zlib.gunzipSync(fs.readFileSync(REP_GZ)).toString('utf8'));
const boerickeRep = JSON.parse(zlib.gunzipSync(fs.readFileSync(BOERICKE_REP_GZ)).toString('utf8'));
const boerickeMm = JSON.parse(zlib.gunzipSync(fs.readFileSync(MM_GZ)).toString('utf8'));
const studyMm = JSON.parse(zlib.gunzipSync(fs.readFileSync(STUDY_MM_GZ)).toString('utf8'));
const taxData = JSON.parse(zlib.gunzipSync(fs.readFileSync(TAX_GZ)).toString('utf8'));

async function extractPdfPages(filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, disableFontFace: true, verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p);
    const tc = await pg.getTextContent();
    let lastY = null;
    const parts = [];
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) parts.push('\n');
      else if (parts.length > 0 && parts[parts.length - 1] !== '\n' && !parts[parts.length - 1].endsWith(' ') && !it.str.startsWith(' ')) parts.push(' ');
      parts.push(it.str);
      lastY = y;
    }
    pages.push({ page: p, text: parts.join('').replace(/[ \t]+\n/g, '\n').trim() });
  }
  return pages;
}

// Build fast remedy abbreviation + name lookup
const abbrevMap = new Map();
const nameMap = new Map();
for (const r of rep.remedies) {
  abbrevMap.set(r.abbrev.toLowerCase(), r.id);
  abbrevMap.set(r.abbrev.replace(/\.$/, '').toLowerCase(), r.id);
  nameMap.set(r.name.toLowerCase(), r.id);
  const altClean = r.alt.replace(/^\{|\}$/g, '');
  for (const a of altClean.split(',')) {
    const c = a.replace(/^"|"$|^\s+|\s+$/g, '').toLowerCase();
    if (c && !nameMap.has(c)) nameMap.set(c, r.id);
  }
}

const EXTRA_ABBREVS = {
  'ars.alb': 'Ars.', 'ars. alb': 'Ars.', 'kali.c': 'Kali-c.', 'kali. c': 'Kali-c.', 'kali carb': 'Kali-c.',
  'lyco': 'Lyc.', 'opium': 'Op.', 'tuber': 'Tub.', 'sepia': 'Sep.', 'hyos': 'Hyos.', 'verat.a': 'Verat.',
  'verat.alb': 'Verat.', 'verat. alb': 'Verat.', 'mag.ph': 'Mag-p.', 'mag. ph': 'Mag-p.', 'rhus t': 'Rhus-t.',
  'rhus.t': 'Rhus-t.', 'nat.m': 'Nat-m.', 'nat.s': 'Nat-s.', 'nat.c': 'Nat-c.', 'natr mur': 'Nat-m.',
  'ant.c': 'Ant-c.', 'ant.t': 'Ant-t.', 'lil.t': 'Lil-t.', 'urum': 'Aur.', 'bis': 'Bism.', 'helleb': 'Hell.',
  'arum.t': 'Arum-t.', 'borax': 'Borx.', 'can.i': 'Cann-i.', 'calc.c': 'Calc.', 'calc.p': 'Calc-p.',
  'calc.f': 'Calc-f.', 'calc.fl': 'Calc-f.', 'nit.ac': 'Nit-ac.', 'ran.b': 'Ran-b.', 'podo': 'Podo.',
  'nux.v': 'Nux-v.', 'nux v': 'Nux-v.', 'nux vom': 'Nux-v.', 'nux': 'Nux-v.', 'phyto': 'Phyt.',
  'led.p': 'Led.', 'secale': 'Sec.', 'cham': 'Cham.', 'caust': 'Caust.', 'bellad': 'Bell.',
  'phosphor': 'Phos.', 'phos': 'Phos.', 'china': 'Chin.', 'bryon': 'Bry.', 'pulsat': 'Puls.',
  'aconite': 'Acon.', 'acon': 'Acon.', 'iodine': 'Iod.', 'sulph': 'Sulph.', 'sul': 'Sulph.',
  'ammon carb': 'Am-c.', 'mur ac': 'Mur-ac.', 'kali hyd': 'Kali-i.', 'kali nit': 'Kali-n.',
  'hydrocy acid': 'Hydr-ac.', 'acetic acid': 'Acet-ac.', 'benzoic acid': 'Benz-ac.', 'euph': 'Euphr.',
  'ipecac': 'Ip.', 'camphor': 'Camph.', 'cimicif': 'Cimic.', 'cann ind': 'Cann-i.', 'tarantula': 'Tarent.',
  'absinth': 'Absin.', 'millefol': 'Mill.', 'rhus': 'Rhus-t.', 'verat': 'Verat.', 'merc': 'Merc.',
  'sil': 'Sil.', 'lach': 'Lach.', 'arn': 'Arn.', 'bapt': 'Bapt.', 'gels': 'Gels.', 'ferr phos': 'Ferr-p.',
  'spong': 'Spong.', 'hepar': 'Hep.', 'plb': 'Plb.', 'carb-v': 'Carb-v.', 'carbo v': 'Carb-v.',
  'carbo veg': 'Carb-v.', 'staph': 'Staph.', 'coloc': 'Coloc.', 'aloe': 'Aloe', 'apis': 'Apis',
  'thuia': 'Thuj.', 'thuja': 'Thuj.', 'arg n': 'Arg-n.', 'arg nit': 'Arg-n.',
};
for (const [k, target] of Object.entries(EXTRA_ABBREVS)) {
  const id = abbrevMap.get(target.toLowerCase());
  if (id) abbrevMap.set(k, id);
}

function matchRemedyToken(tok) {
  const c = tok
    .replace(/\*/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[\.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!c || c.length < 2) return null;
  if (abbrevMap.has(c)) return abbrevMap.get(c);
  if (abbrevMap.has(c.replace(/\./g, ' '))) return abbrevMap.get(c.replace(/\./g, ' '));
  if (abbrevMap.has(c.replace(/\./g, '-'))) return abbrevMap.get(c.replace(/\./g, '-'));
  if (nameMap.has(c)) return nameMap.get(c);
  return null;
}

// =========================================================================
// 1. ALLEN'S KEYNOTES REPERTORIAL INDEX (`allen-rep.json.gz`, IDs 2_000_001+)
// =========================================================================
console.log("Parsing Allen's H.N. Singh Repertory (pp. 442-552)...");
const allenPages = await extractPdfPages(ALLEN_PDF);
const ALLEN_MAIN_CHAPS = new Set([
  'MIND', 'VERTIGO', 'HEAD', 'EYE', 'EYES', 'VISION', 'EAR', 'EARS', 'HEARING',
  'NOSE', 'NOSE AND SMELL', 'FACE', 'MOUTH', 'TASTE', 'TEETH', 'THROAT',
  'STOMACH', 'ABDOMEN', 'RECTUM', 'STOOL', 'URINARY SYSTEM', 'URINE',
  'GENITALIA', 'FEMALE GENITALIA', 'MALE GENITALIA', 'LARYNX', 'RESPIRATION',
  'COUGH', 'EXPECTORATION', 'CHEST', 'BACK', 'EXTREMITIES', 'SLEEP',
  'CHILL', 'FEVER', 'PERSPIRATION', 'SKIN', 'GENERALITIES', 'MODALITIES',
]);

const allenRepLines = [];
for (const p of allenPages) {
  if (p.page < 442) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || /^\d+$/.test(l)) continue;
    allenRepLines.push(l);
  }
}

const allenChapters = [];
const allenRubrics = [];
const allenRr = {};
let aChapSeq = 0;
let aRubSeq = 2_000_000;
let curAChap = null;
let curAMother = null;
let bulletBuf = '';

function flushBullet() {
  if (!bulletBuf || !curAChap) { bulletBuf = ''; return; }
  const clean = bulletBuf.replace(/^•\s*/, '').replace(/\s+/g, ' ').trim();
  bulletBuf = '';
  const m = clean.match(/^(.*?)\s+[-–—]\s+([A-Za-z0-9.,;\s\-\*\(\)]+)$/);
  let rubText = clean;
  let remStr = '';
  if (m && m[1] && m[2]) {
    rubText = m[1].trim();
    remStr = m[2].trim();
  }
  if (!rubText || rubText.length < 3) return;
  const remIds = [];
  const seen = new Set();
  for (const tok of remStr.split(/[;,]/)) {
    const rid = matchRemedyToken(tok);
    if (rid && !seen.has(rid)) {
      seen.add(rid);
      remIds.push(rid, 3); // Allen's Keynotes rubrics represent characteristic Grade-3 keynotes
    }
  }
  aRubSeq += 1;
  const motherId = curAMother ? curAMother[0] : -1;
  const fullPath = curAMother ? `${curAMother[4]}, ${rubText}` : `${curAChap.name}, ${rubText}`;
  const t = [aRubSeq, motherId, 0, curAChap.id, fullPath, rubText, 0];
  allenRubrics.push(t);
  if (remIds.length > 0) allenRr[String(aRubSeq)] = remIds;
  if (curAMother) curAMother[6] += 1;
}

for (let i = 0; i < allenRepLines.length; i++) {
  const l = allenRepLines[i];
  const isAllCaps = /^[A-Z][A-Z0-9\s,&\-]{2,38}$/.test(l) && !l.startsWith('•');
  if (isAllCaps) {
    flushBullet();
    if (ALLEN_MAIN_CHAPS.has(l)) {
      const chapName = l.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
      if (!curAChap || curAChap.name.toUpperCase() !== l) {
        aChapSeq += 1;
        curAChap = { id: aChapSeq, name: chapName };
        allenChapters.push(curAChap);
        curAMother = null;
      }
      continue;
    }
    if (curAChap) {
      aRubSeq += 1;
      const t = [aRubSeq, -1, 1, curAChap.id, `${curAChap.name}, ${l}`, l, 0];
      allenRubrics.push(t);
      curAMother = t;
      continue;
    }
  }
  if (l.startsWith('•')) {
    flushBullet();
    bulletBuf = l;
  } else if (bulletBuf) {
    bulletBuf += (bulletBuf.endsWith('-') ? '' : ' ') + l;
  }
}
flushBullet();

fs.writeFileSync(OUT_ALLEN_REP, zlib.gzipSync(JSON.stringify({
  source: "Allen's Keynotes Repertorial Index (Dr. H. N. Singh)",
  chapters: allenChapters,
  remedies: rep.remedies,
  rubrics: allenRubrics,
  rr: allenRr,
}), { level: 6 }));
console.log(`Saved ${OUT_ALLEN_REP}: ${allenChapters.length} chapters, ${allenRubrics.length} rubrics, ${Object.keys(allenRr).length} mapped.`);

// =========================================================================
// 2. PHILOSOPHY & REFERENCE CORPUS (`philosophy-corpus.json.gz`)
// =========================================================================
console.log('Extracting Organon, Kent Philosophy, Allen Bowel Nosodes, and Nash Groupings...');
const organonPages = await extractPdfPages(ORGANON_PDF);
const organonEntries = [];
let curSecNum = null;
let curSecLines = [];
function flushOrg() {
  if (curSecNum !== null && curSecLines.length > 0) {
    const content = curSecLines.join(' ').replace(/\s+/g, ' ').trim();
    organonEntries.push({
      id: `org-${curSecNum}`,
      book: 'organon',
      title: `Organon § ${curSecNum}`,
      content,
    });
  }
}
for (const p of organonPages) {
  if (p.page < 35) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('Organon of Medicine') || /^Page \d+$/.test(l)) continue;
    const m = l.match(/^Sec\.\s+(\d+)\s*(.*)$/);
    if (m) {
      flushOrg();
      curSecNum = Number(m[1]);
      curSecLines = m[2] ? [m[2]] : [];
    } else if (curSecNum !== null) {
      curSecLines.push(l);
    }
  }
}
flushOrg();

const philPages = await extractPdfPages(KENT_PHIL_PDF);
const kentPhilEntries = [];
let curLec = null;
let curLecLines = [];
function flushPhil() {
  if (curLec && curLecLines.length > 0) {
    kentPhilEntries.push({
      id: `phil-${kentPhilEntries.length + 1}`,
      book: 'kent-philosophy',
      title: curLec === 'Preface by Professor James Tyler Kent' ? 'Foundational Methodology Preface' : curLec,
      content: curLecLines.join(' ').replace(/\s+/g, ' ').trim().slice(0, 6000)
        .replace(/^Pr\s+James\s+Tyler\s+KENT\s*\([^)]*\)[\s\S]*?(?="These lectures were delivered)/i, '')
        .replace(/\s*Docteur\s+James\s+Tyler\s+Kent[\s\S]*$/i, '')
        .trim(),
    });
  }
}
for (const p of philPages) {
  if (p.page < 3) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('Lectures on Homoeopathic Philosophy') || /^Page \d+$/.test(l)) continue;
    if (/^LECTURE\s+\d+\b/i.test(l) || /^LECTURE\s+[IVXLC]+\b/i.test(l) || l === 'Preface by Professor James Tyler Kent') {
      flushPhil();
      curLec = l;
      curLecLines = [];
    } else if (curLec) {
      curLecLines.push(l);
    }
  }
}
flushPhil();

// Allen Bowel Nosodes clinical guide (pp. 423-437)
const bowelEntries = [];
let bTitle = 'The Bowel Nosodes — Introduction';
let bLines = [];
for (const p of allenPages) {
  if (p.page < 423 || p.page > 437) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || /^\d+$/.test(l)) continue;
    if (/^(BACILLUS|DYSENTERIAE|SYCOTIC|MUTABILE|FAECALIS|INDICATIONS FOR THE USE)/.test(l) && l.length < 70) {
      if (bLines.length > 0) {
        bowelEntries.push({
          id: `bowel-${bowelEntries.length + 1}`,
          book: 'bowel-nosodes',
          title: bTitle,
          content: bLines.join(' ').replace(/\s+/g, ' ').trim(),
        });
      }
      bTitle = l;
      bLines = [];
    } else {
      bLines.push(l);
    }
  }
}
if (bLines.length > 0) {
  bowelEntries.push({
    id: `bowel-${bowelEntries.length + 1}`,
    book: 'bowel-nosodes',
    title: bTitle,
    content: bLines.join(' ').replace(/\s+/g, ' ').trim(),
  });
}

// Nash Therapeutic Index & Grouping (pp. 4-11 & 167-171)
const nashPages = await extractPdfPages(NASH_PDF);
const nashIndexEntries = [];
for (const p of nashPages) {
  if ((p.page >= 4 && p.page <= 10) || p.page >= 167) {
    const clean = p.text
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('Leaders in Homoeopathic Therapeutics') && !/^Page \d+$/.test(s))
      .join(' ')
      .replace(/\s+/g, ' ');
    if (clean.length > 80) {
      nashIndexEntries.push({
        id: `nash-ref-${p.page}`,
        book: 'nash-index',
        title: p.page <= 10 ? `Clinical Remedy Grouping (p.${p.page})` : `Therapeutic Key Index (p.${p.page})`,
        content: clean,
      });
    }
  }
}

const allPhilosophy = [...organonEntries, ...kentPhilEntries, ...bowelEntries, ...nashIndexEntries];
fs.writeFileSync(OUT_PHILOSOPHY, zlib.gzipSync(JSON.stringify({ entries: allPhilosophy }), { level: 6 }));
console.log(`Saved ${OUT_PHILOSOPHY}: Organon=${organonEntries.length}, KentPhil=${kentPhilEntries.length}, BowelNosodes=${bowelEntries.length}, NashIndex=${nashIndexEntries.length}`);

// =========================================================================
// 3. INTERACTIVE REMEDY RELATIONSHIP GRAPH (`remedy-relations.json.gz`)
// =========================================================================
const relationsMap = {};
function extractRelsFromText(text) {
  const res = { complementary: [], antidotes: [], inimical: [], followsWell: [], compare: [] };
  const segs = [
    ['complementary', /Complementary\s*[:;]\s*(.+?)(?=(?:\.\s+(?:[A-Z]|Compare|Antidote|Incompatible|Inimical|Follows))|(?:\.(?:\s|$))|(?:Complementary|Antidotes?|Inimical|Incompatible|Follows?\s+well|Compare)\s*[:;]|$)/gi],
    ['antidotes', /Antidotes?\s*[:;]\s*(.+?)(?=(?:\.\s+(?:[A-Z]|Compare|Complementary|Incompatible|Inimical|Follows))|(?:\.(?:\s|$))|(?:Complementary|Antidotes?|Inimical|Incompatible|Follows?\s+well|Compare)\s*[:;]|$)/gi],
    ['inimical', /(?:Inimical|Incompatible)\s*[:;]\s*(.+?)(?=(?:\.\s+(?:[A-Z]|Compare|Complementary|Antidote|Follows))|(?:\.(?:\s|$))|(?:Complementary|Antidotes?|Inimical|Incompatible|Follows?\s+well|Compare)\s*[:;]|$)/gi],
    ['followsWell', /Follows?\s+well\s*[:;]\s*(.+?)(?=(?:\.\s+(?:[A-Z]|Compare|Complementary|Antidote|Incompatible))|(?:\.(?:\s|$))|(?:Complementary|Antidotes?|Inimical|Incompatible|Follows?\s+well|Compare)\s*[:;]|$)/gi],
    ['compare', /Compare\s*[:;]\s*(.+?)(?=(?:\.\s+(?:[A-Z]|Complementary|Antidote|Incompatible|Inimical|Follows))|(?:\.(?:\s|$))|(?:Complementary|Antidotes?|Inimical|Incompatible|Follows?\s+well)\s*[:;]|$)/gi],
  ];
  for (const [key, re] of segs) {
    const seen = new Set();
    let m;
    while ((m = re.exec(text)) !== null) {
      for (const tok of m[1].split(/[;,]/)) {
        const rid = matchRemedyToken(tok);
        if (rid && !seen.has(rid)) {
          seen.add(rid);
          res[key].push(rid);
        }
      }
    }
  }
  return res;
}

for (const ch of boerickeMm.chapters) {
  const relSec = ch.sections.find((s) => /relationship/i.test(s.heading));
  if (!relSec) continue;
  const parsed = extractRelsFromText(relSec.content);
  const total = Object.values(parsed).reduce((a, b) => a + b.length, 0);
  if (total > 0) {
    // Filter self-references
    for (const k of Object.keys(parsed)) {
      parsed[k] = parsed[k].filter((id) => id !== ch.remedyId);
    }
    relationsMap[ch.remedyId] = parsed;
  }
}
fs.writeFileSync(OUT_RELATIONS, zlib.gzipSync(JSON.stringify({ entries: relationsMap }), { level: 6 }));
console.log(`Saved ${OUT_RELATIONS}: ${Object.keys(relationsMap).length} remedies with structured relationship graphs.`);

// =========================================================================
// 4. EXPAND TAXONOMY + THERMAL (FROM KENT REPERTORY) + MIASMS (FROM BOOKS)
// =========================================================================
// First expand Kingdom/Family deterministically for remaining active Kent remedies
const EXTRA_BOTANICAL = [
  [/\b(aconitinum|atropinum|apomorphinum|chininum|cinchoninum|cocainum|codeinum|strychninum|veratrinum|morphinum)\b/i, 'Plant Alkaloid'],
  [/\b(arum\s|arisaema|caladium)\b/i, 'Araceae'],
  [/\b(asclepias|calotropis|condurango)\b/i, 'Asclepiadaceae'],
  [/\b(ailanthus|cedron|quassia|simaruba)\b/i, 'Simaroubaceae'],
  [/\b(alstonia|aspidosperma|rauwolfia|strophanthus|vinca)\b/i, 'Apocynaceae'],
  [/\b(agathis|abies|thuja|pinus|juniperus)\b/i, 'Coniferae'],
  [/\b(aletris|asparagus|yucca|trillium|convallaria)\b/i, 'Liliaceae / Asparagaceae'],
  [/\b(anthemis|centaurea|erigeron|tanacetum|inula)\b/i, 'Compositae (Asteraceae)'],
  [/\b(arundo|lolium|avena|secale?)\b/i, 'Gramineae (Poaceae)'],
  [/\b(convolvulus|jalapa|ipomoea)\b/i, 'Convolvulaceae'],
  [/\b(cornus|chionanthus|ceanothus|chimaphila|castanea|cotyledon|cubeba|cajuputum|cainca|canchalagua|calliandra|cascarilla|coriaria|cypripedium|daphne|derris|asimina|alfalfa|angophora)\b/i, 'Plant (Botanical)'],
];
const EXTRA_ANIMAL = [
  [/\b(cygnus|haliaeetus|buteo|falcon|corvus|pelecanus)\b/i, 'Aves (Birds)'],
  [/\b(coccinella|doryphora|musca|culex|vespa|formica|blatta)\b/i, 'Insecta (Insects)'],
  [/\b(amphisbaena|heloderma|lacerta|anguis)\b/i, 'Reptilia'],
  [/\b(colostrum|lac\b)\b/i, 'Lac / Mammalian'],
];
const EXTRA_MINERAL = [
  [/\b(alcoholus|amylenum|anilinum|benzolum|chloroformum|chloralum|bartfelder|carlsbad|aqua|nitro|aethyl|naphthalin|creosot|paraffin|petroleum|picric)\b/i, 'Chemical / Mineral / Aqua'],
];
const EXTRA_FUNGI = [
  [/\b(cladonia|cetraria|sticta)\b/i, 'Lichen / Fungi'],
];

// Thermal derivation directly from Repertorium Publicum canonical thermal rubrics!
const chillyStrong = new Set();
const chillyMod = new Set();
const hotStrong = new Set();
const hotMod = new Set();
for (const rid of [50864, 51432, 50848]) { // cold in general agg., vital heat lack of, cold air agg.
  const flat = rep.rr[String(rid)] || [];
  for (let i = 0; i < flat.length; i += 2) {
    if (flat[i + 1] >= 2) chillyStrong.add(flat[i]);
    else chillyMod.add(flat[i]);
  }
}
for (const rid of [52448, 52456, 52453]) { // warm agg., warm room agg., warm bed agg.
  const flat = rep.rr[String(rid)] || [];
  for (let i = 0; i < flat.length; i += 2) {
    if (flat[i + 1] >= 2) hotStrong.add(flat[i]);
    else hotMod.add(flat[i]);
  }
}

// Explicit miasmatic keywords from Boericke MM, Allen, Kent, Nash texts
const bookCorpusByRemedy = new Map();
for (const ch of boerickeMm.chapters) {
  bookCorpusByRemedy.set(ch.remedyId, ch.sections.map((s) => s.content).join(' '));
}
for (const arr of [studyMm.allen, studyMm.kent, studyMm.nash]) {
  for (const ch of arr) {
    const prev = bookCorpusByRemedy.get(ch.remedyId) || '';
    bookCorpusByRemedy.set(ch.remedyId, prev + ' ' + ch.sections.map((s) => s.content).join(' '));
  }
}

const enrichedEntries = { ...taxData.entries };
for (const r of rep.remedies) {
  const existing = enrichedEntries[r.id] || null;
  let entry = existing ? { ...existing } : null;

  if (!entry) {
    const full = `${r.name} ${r.alt}`.toLowerCase();
    if (/aids nosode|nosode/i.test(full)) {
      entry = { kingdom: 'Nosode', family: 'Clinical Nosode', source: 'Classical Homeopathic Classification' };
    } else {
      for (const [re, fam] of EXTRA_ANIMAL) {
        if (re.test(full)) { entry = { kingdom: 'Animal', family: fam, source: 'Classical Zoological Classification' }; break; }
      }
      if (!entry) {
        for (const [re, fam] of EXTRA_MINERAL) {
          if (re.test(full)) { entry = { kingdom: 'Mineral', family: fam, source: 'Pharmacopoeial Mineral/Chemical Group' }; break; }
        }
      }
      if (!entry) {
        for (const [re, fam] of EXTRA_FUNGI) {
          if (re.test(full)) { entry = { kingdom: 'Fungi', family: fam, source: 'Botanical/Lichen Taxonomy' }; break; }
        }
      }
      if (!entry) {
        for (const [re, fam] of EXTRA_BOTANICAL) {
          if (re.test(full)) { entry = { kingdom: 'Plant', family: fam, source: 'Botanical Taxonomy' }; break; }
        }
      }
    }
  }

  // Thermal from Kent Rubrics
  const isChilly = chillyStrong.has(r.id) || (chillyMod.has(r.id) && !hotStrong.has(r.id));
  const isHot = hotStrong.has(r.id) || (hotMod.has(r.id) && !chillyStrong.has(r.id));
  let thermal = null;
  if (chillyStrong.has(r.id) && hotStrong.has(r.id)) thermal = 'Ambithermal';
  else if (isChilly && !isHot) thermal = 'Chilly';
  else if (isHot && !isChilly) thermal = 'Hot';
  else if (isChilly && isHot) thermal = 'Ambithermal';

  // Miasms from verified MM texts
  const text = bookCorpusByRemedy.get(r.id) || '';
  const miasms = [];
  if (/\b(antipsoric|psoric|psora)\b/i.test(text)) miasms.push('Psora');
  if (/\b(antisycotic|sycotic|sycosis|fig-warts|condylomata)\b/i.test(text)) miasms.push('Sycosis');
  if (/\b(antisyphilitic|syphilitic|syphilis)\b/i.test(text)) miasms.push('Syphilis');
  if (/\b(tubercular|tuberculosis|anti-tubercular)\b/i.test(text)) miasms.push('Tubercular');

  if (entry || thermal || miasms.length > 0) {
    enrichedEntries[r.id] = {
      ...(entry || { kingdom: null, family: null, source: null }),
      thermal,
      miasms,
    };
  }
}

fs.writeFileSync(TAX_GZ, zlib.gzipSync(JSON.stringify({ entries: enrichedEntries }), { level: 6 }));
const activeCountTax = rep.remedies.filter((r) => (rep.remedyRubricTotals[String(r.id)] || 0) > 0 && enrichedEntries[r.id]?.kingdom).length;
console.log(`Updated ${TAX_GZ}: ${Object.keys(enrichedEntries).length} total entries, active Kent remedies with Kingdom=${activeCountTax}/669.`);

// =========================================================================
// 5. RESOLVE REPERTORY CROSS-REFERENCES (`repertory-crossrefs.json.gz`)
// =========================================================================
const crossrefs = {};
// Build lookup index over Boericke Rep chapters & rubrics
const boerChapByUpper = new Map(boerickeRep.chapters.map((c) => [c.name.toUpperCase(), c.id]));
const boerRubricTargets = boerickeRep.rubrics.map((r) => ({
  id: r[0],
  chapterId: r[3],
  fullpath: r[4],
  leafLower: (r[5] || '').toLowerCase(),
  fullLower: r[4].toLowerCase(),
}));

let resolvedCount = 0;
for (const r of boerickeRep.rubrics) {
  const m = r[4].match(/\(\s*See\s+([^\)]+?)\s*\)/i);
  if (!m) continue;
  const targetExpr = m[1].replace(/\.$/, '').trim();
  const parts = targetExpr.split(/\s+-\s+/);
  const term = parts[0].trim().toLowerCase();
  const targetChapUpper = parts[1]?.trim().toUpperCase();
  const preferredChapId = targetChapUpper ? boerChapByUpper.get(targetChapUpper) : r[3];

  let match = boerRubricTargets.find(
    (cand) =>
      cand.id !== r[0] &&
      (!preferredChapId || cand.chapterId === preferredChapId) &&
      (cand.leafLower === term || cand.leafLower.startsWith(term + ' '))
  );
  if (!match) {
    match = boerRubricTargets.find(
      (cand) => cand.id !== r[0] && (cand.leafLower === term || cand.fullLower.includes(`, ${term}`))
    );
  }
  if (match) {
    resolvedCount++;
    crossrefs[r[0]] = {
      label: `See ${targetExpr}`,
      targetRubricId: match.id,
      targetChapterId: match.chapterId,
      targetPath: match.fullpath,
    };
  }
}
fs.writeFileSync(OUT_CROSSREFS, zlib.gzipSync(JSON.stringify({ entries: crossrefs }), { level: 6 }));
console.log(`Saved ${OUT_CROSSREFS}: resolved ${resolvedCount} Boericke (See ...) cross-references.`);
