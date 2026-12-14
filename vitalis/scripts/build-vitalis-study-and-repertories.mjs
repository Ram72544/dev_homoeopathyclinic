import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK_DIR = process.cwd();
const REP_GZ = path.join(WORK_DIR, 'vitalis/data/etl/repertory-publicum.json.gz');
const MM_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/boericke-mm.json.gz');
const BOERICKE_PDF = path.join(WORK_DIR, 'public/books/boericke-materia-medica-repertory.pdf');
const ALLEN_PDF = path.join(WORK_DIR, 'public/books/allens-keynotes.pdf');
const KENT_PDF = path.join(WORK_DIR, 'public/books/kent-materia-medica.pdf');
const NASH_PDF = path.join(WORK_DIR, 'public/books/nash-leaders-therapeutics.pdf');

const OUT_STUDY_MM = path.join(WORK_DIR, 'vitalis/data/runtime/study-mm.json.gz');
const OUT_BOERICKE_REP = path.join(WORK_DIR, 'vitalis/data/etl/boericke-rep.json.gz');
const OUT_TAXONOMY = path.join(WORK_DIR, 'vitalis/data/runtime/remedy-taxonomy.json.gz');

const pdfjsPath = path.join(WORK_DIR, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs');
const pdfjs = await import(pathToFileURL(pdfjsPath).href);

const rep = JSON.parse(zlib.gunzipSync(fs.readFileSync(REP_GZ)).toString('utf8'));
const boerickeMm = JSON.parse(zlib.gunzipSync(fs.readFileSync(MM_GZ)).toString('utf8'));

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

// --- Build Canonical Remedy Name/Abbrev Resolver ---
function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ï/g, 'i')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+-\s+.*$/, '')
    .replace(/sulfur/g, 'sulphur')
    .replace(/natrium/g, 'natrum')
    .replace(/kalium/g, 'kali')
    .replace(/magnesium/g, 'magnesia')
    .replace(/aluminum/g, 'alumina')
    .replace(/thuya/g, 'thuja')
    .replace(/syphillinum/g, 'syphilinum')
    .replace(/lillium/g, 'lilium')
    .replace(/melifica/g, 'mellifica')
    .replace(/actea/g, 'actaea')
    .replace(/colchicum autumnale/g, 'colchicum')
    .replace(/lole?um/g, 'lolium')
    .replace(/xantoxylum/g, 'xanthoxylum')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const lookupMap = new Map(); // normalized full name/abbrev -> remedy object
const firstWordMap = new Map(); // unique first word if unequivocal

function regKey(k, rem) {
  if (!k) return;
  if (!lookupMap.has(k)) lookupMap.set(k, rem);
}

for (const r of rep.remedies) {
  regKey(normKey(r.name), r);
  regKey(normKey(r.abbrev), r);
  const altClean = r.alt.replace(/^\{|\}$/g, '');
  for (const a of altClean.split(',')) {
    const c = a.replace(/^"|"$|^\s+|\s+$/g, '');
    if (c) regKey(normKey(c), r);
  }
}

// Explicit well-known classical synonyms / historical titles in Allen, Kent & Nash
const MANUAL_ALIASES = {
  'acetic acidum': 'Acet-ac.',
  'actaea racemosa': 'Cimic.',
  'actea racemosa': 'Cimic.',
  'cimicifuga racemosa': 'Cimic.',
  'arterias rubens': 'Aster.',
  'asterias rubens': 'Aster.',
  'borax veneta': 'Borx.',
  'bovista lycoperdon': 'Bov.',
  'calcarea ostrearum': 'Calc.',
  'calcarea carbonica': 'Calc.',
  'calcarea fluorica': 'Calc-f.',
  'calcarea fluor': 'Calc-f.',
  'calcarea phosphorica': 'Calc-p.',
  'calcarea phos': 'Calc-p.',
  'calcarea sulfurica': 'Calc-s.',
  'calcarea sulphurica': 'Calc-s.',
  'camphora officinalis': 'Camph.',
  'camphor': 'Camph.',
  'cantharis vesicatoria': 'Canth.',
  'carbo vegetabilis': 'Carb-v.',
  'carbo veg': 'Carb-v.',
  'carbolic acid': 'Carb-ac.',
  'carbolicum acidum': 'Carb-ac.',
  'fluoric acid': 'Fl-ac.',
  'fluoricum acidum': 'Fl-ac.',
  'muriatic acid': 'Mur-ac.',
  'muriaticum acidum': 'Mur-ac.',
  'nitric acid': 'Nit-ac.',
  'nitricum acidum': 'Nit-ac.',
  'phosphoric acid': 'Ph-ac.',
  'phosphoricum acidum': 'Ph-ac.',
  'picric acid': 'Pic-ac.',
  'picricum acidum': 'Pic-ac.',
  'sulphuric acid': 'Sul-ac.',
  'sulphuricum acidum': 'Sul-ac.',
  'lactic acid': 'Lac-ac.',
  'benzoic acid': 'Benz-ac.',
  'oxalic acid': 'Ox-ac.',
  'cina maritima': 'Cina',
  'cinchona officinalis': 'Chin.',
  'china': 'Chin.',
  'china officinalis': 'Chin.',
  'colchicum autumnale': 'Colch.',
  'cucurbita pepo': 'Cuc-p.',
  'ferrum metallicum': 'Ferr.',
  'hepar sulphur': 'Hep.',
  'hepar sulphuris calcareum': 'Hep.',
  'hepar sulfuris calcareum': 'Hep.',
  'iodum': 'Iod.',
  'iodium': 'Iod.',
  'kali carbonicum': 'Kali-c.',
  'kali bichromicum': 'Kali-bi.',
  'kali bromatum': 'Kali-br.',
  'kali hydroiodicum': 'Kali-i.',
  'kali iodatum': 'Kali-i.',
  'kali muriaticum': 'Kali-m.',
  'kali phosphoricum': 'Kali-p.',
  'kali sulphuricum': 'Kali-s.',
  'lachesis': 'Lach.',
  'lachesis mutus': 'Lach.',
  'lac vaccinum defloratum': 'Lac-d.',
  'lac defloratum': 'Lac-d.',
  'lycopodium': 'Lyc.',
  'lyssinum': 'Lyss.',
  'mercurius': 'Merc.',
  'mercurius solubilis': 'Merc.',
  'mercurius biniodatus': 'Merc-i-r.',
  'mercurius proto iodatus': 'Merc-i-f.',
  'mercurius dulc': 'Merc-d.',
  'naja tripudians': 'Naja',
  'natrum phos': 'Nat-p.',
  'natrum mur': 'Nat-m.',
  'natrum carb': 'Nat-c.',
  'natrum sulph': 'Nat-s.',
  'platina': 'Plat.',
  'pulsatilla': 'Puls.',
  'pulsatilla nigricans': 'Puls.',
  'pyrogen': 'Pyrog.',
  'rhus toxicodendron': 'Rhus-t.',
  'sambucus nigra': 'Samb.',
  'secale cornutum': 'Sec.',
  'selenium': 'Sel.',
  'sepia officinalis': 'Sep.',
  'silicea terra': 'Sil.',
  'silicea': 'Sil.',
  'spigelia': 'Spig.',
  'spigelia anthelmia': 'Spig.',
  'spongia': 'Spong.',
  'stannum': 'Stann.',
  'stannum metallicum': 'Stann.',
  'sulphur': 'Sulph.',
  'tarantula hispana': 'Tarent.',
  'tarentula hispana': 'Tarent.',
  'tarentula': 'Tarent.',
  'terebinthinae oleum': 'Ter.',
  'terebinthina': 'Ter.',
  'tuberculinum bovinum': 'Tub.',
  'tuberculinum': 'Tub.',
  'valeriana': 'Valer.',
  'amylis nitris': 'Amyl-ns.',
  'amyleum nitrosum': 'Amyl-ns.',
  'antimonium crudum': 'Ant-c.',
  'antimonium tartaricum': 'Ant-t.',
  'asa foetida': 'Asaf.',
  'asafoetida': 'Asaf.',
  'baptisia': 'Bapt.',
  'berberis': 'Berb.',
  'bufo': 'Bufo',
  'caladium': 'Calad.',
  'camphora': 'Camph.',
  'coca': 'Coca',
  'glonoine': 'Glon.',
  'glonoinum': 'Glon.',
  'marum verum teucrium': 'Teucr.',
  'apocynum cann': 'Apoc.',
  'asclepias tub': 'Asc-t.',
  'ranunculus bulb': 'Ran-b.',
  'asclepias': 'Asc-t.',
  'asclepias tuberosa': 'Asc-t.',
  'asclepias syriaca': 'Asc-c.',
  'sticta pulmonaria': 'Stict.',
  'eupatorium purpureum': 'Eup-pur.',
  'eupatorium perfoliatum': 'Eup-per.',
  'equisetum hyemale': 'Equis-h.',
  'phytolacca decandra': 'Phyt.',
  'caulophyllum thalictroides': 'Caul.',
  'collinsonia canadensis': 'Coll.',
  'helonias dioica': 'Helon.',
  'veratrum viride': 'Verat-v.',
  'lachnanthes tinc': 'Lachn.',
  'asclepias vincetoxicum': 'Vinc.',
  'colocynth': 'Coloc.',
  'chamomilla': 'Cham.',
  'veratrum album': 'Verat.',
  'stramonium': 'Stram.',
  'nux vomica': 'Nux-v.',
  'nux moschata': 'Nux-m.',
  'aconitum napellus': 'Acon.',
  'aconitum': 'Acon.',
  'arsenicum album': 'Ars.',
  'bryonia alba': 'Bry.',
  'bryonia': 'Bry.',
  'hyoscyamus': 'Hyos.',
  'hyoscyamus niger': 'Hyos.',
  'ignatia': 'Ign.',
  'ignatia amara': 'Ign.',
  'podophyllum': 'Podo.',
  'podophyllum peltatum': 'Podo.',
  'rheum': 'Rheum',
  'ruta': 'Ruta',
  'ruta graveolens': 'Ruta',
  'sabadilla': 'Sabad.',
  'sabina': 'Sabin.',
  'thuia': 'Thuj.',
  'thuja occidentalis': 'Thuj.',
  'bacillus morgan bach': 'Morg.',
  'bacillus proteus bach': 'Prot.',
  'bacillus no 7 paterson': 'Bac-7.',
  'bacillus gaertner bach': 'Gaert.',
  'dysenteriae compound bach': 'Dys-co.',
  'sycotic co paterson': 'Syc-co.',
  'mutabile bach': 'Mut.',
  'faecalis bach': 'Faec.',
  'provings of the x ray': 'X-ray',
  'x ray': 'X-ray',
  'magnetis poli ambo': 'M-ambo.',
  'magnetis polus arcticus': 'M-arct.',
  'magnetis polus australis': 'M-aust.',
  'electricity': 'Elc.',
  'lapis albus': 'Lap-a.',
  'crotalus horridus': 'Crot-h.',
  'mygale lasiodora': 'Myg.',
  'aranea diadema': 'Aran.',
  'theridion curassavicum': 'Ther.',
  'millefolium': 'Mill.',
  'ergotinum': 'Ergot.',
  'secale': 'Sec.',
  'ammon carb': 'Am-c.',
  'ammon mur': 'Am-m.',
  'argentum nit': 'Arg-n.',
  'aurum met': 'Aur.',
  'bar carb': 'Bar-c.',
  'carb an': 'Carb-an.',
  'chelidonium': 'Chel.',
  'cina': 'Cina',
  'cocculus': 'Cocc.',
  'conium': 'Con.',
  'crocus': 'Croc.',
  'cuprum': 'Cupr.',
  'digitalis': 'Dig.',
  'drosera': 'Dros.',
  'dulcamara': 'Dulc.',
  'euphrasia': 'Euphr.',
  'gelsemium': 'Gels.',
  'graphites': 'Graph.',
  'hamamelis': 'Ham.',
  'helleborus': 'Hell.',
  'ipecacuanha': 'Ip.',
  'kreosotum': 'Kreos.',
  'ledum': 'Led.',
  'mezereum': 'Mez.',
  'opium': 'Op.',
  'petroleum': 'Petr.',
  'phosphorus': 'Phos.',
  'plumbum': 'Plb.',
  'psorinum': 'Psor.',
  'rhododendron': 'Rhod.',
  'sanguinaria': 'Sang.',
  'sarsaparilla': 'Sars.',
  'staphysagria': 'Staph.',
  'zincum': 'Zinc.',
  'zincum metallicum': 'Zinc.',
  'alumen': 'Alumn.',
  'asaro europ': 'Asar.',
  'asarum europ': 'Asar.',
  'asarum europaeum': 'Asar.',
  'cistus canadensis': 'Cist.',
  'croton tiglium': 'Crot-t.',
  'gambogia': 'Gamb.',
  'gratiola': 'Grat.',
  'jatropha': 'Jatr.',
  'laurocerasus': 'Laur.',
  'mancinella': 'Manc.',
  'nux juglans': 'Jug-r.',
  'pareira': 'Par.',
  'pareira brava': 'Par.',
  'ratanhia': 'Rat.',
  'robinia pseudacacia': 'Rob.',
  'rumex crispus': 'Rumx.',
  'senega': 'Seneg.',
  'tabacum': 'Tab.',
  'veratrum': 'Verat.',
  'viola odorata': 'Viol-o.',
  'zizia': 'Ziz.',
  'borax': 'Borx.',
  'cadmium sulphuricum': 'Cadm-s.',
  'cantharis': 'Canth.',
  'capsicum': 'Caps.',
  'cinchona': 'Chin.',
  'cinnabaris': 'Cinnb.',
  'cistus canadensis': 'Cist.',
  'coffea': 'Coff.',
  'cyclamen': 'Cycl.',
  'dulcamara': 'Dulc.',
  'guaiacum': 'Guai.',
  'hypericum': 'Hyper.',
  'iodine': 'Iod.',
  'ipeca': 'Ip.',
  'manganum': 'Mang.',
  'mercurius iodatus flavus': 'Merc-i-f.',
  'mercurius iodatus ruber': 'Merc-i-r.',
  'mercurius sulphuricus': 'Merc-s.',
  'phytolacca': 'Phyt.',
  'platinum': 'Plat.',
  'sepia': 'Sep.',
  'spigelia anthelmintica': 'Spig.',
  'squilla': 'Squil.',
  'theridion': 'Ther.',
};

const abbrevLookup = new Map(rep.remedies.map((r) => [r.abbrev.toLowerCase(), r]));
for (const [alias, abbrev] of Object.entries(MANUAL_ALIASES)) {
  const rem = abbrevLookup.get(abbrev.toLowerCase());
  if (rem) lookupMap.set(alias, rem);
}

// Match Boericke MM chapters too
const mmHeadToRem = new Map();
for (const ch of boerickeMm.chapters) {
  const r = rep.remedies.find((x) => x.id === ch.remedyId);
  if (r) {
    mmHeadToRem.set(normKey(ch.heading), r);
    const firstPart = normKey(ch.heading.split(/[-:]/)[0]);
    if (firstPart && !lookupMap.has(firstPart)) lookupMap.set(firstPart, r);
  }
}

function resolveRemedy(rawTitle) {
  const clean = normKey(rawTitle.replace(/\.$/, '').replace(/\s*\d+$/, ''));
  if (!clean) return null;
  if (lookupMap.has(clean)) return lookupMap.get(clean);
  if (mmHeadToRem.has(clean)) return mmHeadToRem.get(clean);
  // Try stripping trailing 'met', 'metallicum', 'officinalis', 'vulgaris'
  const trimmed = clean.replace(/\b(metallicum|met|officinalis|vulgaris|tinctoria|alba|nigra|sativa|maculatum)\b/g, '').replace(/\s+/g, ' ').trim();
  if (trimmed && lookupMap.has(trimmed)) return lookupMap.get(trimmed);
  return null;
}

// =========================================================================
// 1. EXTRACT ALLEN'S KEYNOTES (pp. 20..437) + NATURAL ORDER FAMILIES
// =========================================================================
console.log("Parsing Allen's Keynotes...");
const allenPages = await extractPdfPages(ALLEN_PDF);
const allenLines = [];
for (const p of allenPages) {
  if (p.page < 20 || p.page > 437) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || /^\d+$/.test(l) || /^[A-Z]$/.test(l)) continue;
    if (l.startsWith('ISBN:') || l.startsWith('New Allen')) continue;
    allenLines.push(l);
  }
}

const ALLEN_KNOWN_HEADS = new Set([
  'BACK', 'BLOOD', 'CHEST', 'CHILL', 'CONSTITUTION', 'COUGH', 'DIGESTION', 'EARS',
  'EXPECTORATION', 'EXTREMITIES', 'EYES', 'FACE', 'FEVER', 'FEMALE REPRODUCTIVE SYSTEM',
  'GASTRO-INTESTINAL SYSTEM', 'GENERALS', 'GENITALIA', 'HAEMATURIA', 'HEAD', 'HEART',
  'HISTORY', 'KIDNEYS', 'LARYNX', 'LIVER', 'MENTAL GENERALS', 'MENTALS', 'MIND', 'MOUTH',
  'MODALITIES', 'NECK AND BACK', 'NERVOUS SYSTEM', 'NOSE', 'PERSPIRATION', 'PHYSICAL GENERALS',
  'RECTUM', 'RELATIONS', 'RELATIONSHIP', 'RESPIRATION', 'RESPIRATORY SYSTEM', 'SKIN', 'SLEEP',
  'SPINE', 'STOMACH', 'STOOL', 'TEETH', 'THROAT', 'TONGUE', 'URINARY SYSTEM', 'URINE',
  'CARDIO-VASCULAR SYSTEM', 'MALE REPRODUCTIVE SYSTEM', 'FEMALE SEXUAL SYSTEM', 'MALE SEXUAL SYSTEM',
  'INTRODUCTION', 'CLINICAL', 'DISCUSSION', 'THERAPEUTIC HINTS',
]);

const allenChapters = [];
const seenAllenIds = new Set();
const allenFamilyById = new Map();
let curAllen = null;
let curAllenSec = null;

function flushAllenSec() {
  if (curAllen && curAllenSec && curAllenSec.lines.length > 0) {
    const content = curAllenSec.lines.join(' ').replace(/\s*-\s+/g, '-').replace(/\s+/g, ' ').trim();
    if (content) curAllen.sections.push({ heading: curAllenSec.heading, content });
  }
  curAllenSec = null;
}

function flushAllenChap() {
  flushAllenSec();
  if (curAllen && curAllen.sections.length > 0) {
    const rem = resolveRemedy(curAllen.heading);
    if (rem && !seenAllenIds.has(rem.id)) {
      seenAllenIds.add(rem.id);
      allenChapters.push({
        remedyId: rem.id,
        heading: curAllen.heading,
        subtitle: curAllen.subtitle,
        family: curAllen.family,
        sections: curAllen.sections,
      });
      if (curAllen.family) {
        allenFamilyById.set(rem.id, curAllen.family);
      }
    }
  }
}

const ALLEN_SKIP_CAPS = new Set([
  'THE BOWEL NOSODES',
  'INDICATIONS FOR THE USE OF THE BOWEL NOSODES IN DISEASE',
  'INTRODUCTION',
  'CONTENTS',
]);

for (let i = 0; i < allenLines.length; i++) {
  const l = allenLines[i];
  const next1 = allenLines[i + 1] || '';
  const next2 = allenLines[i + 2] || '';
  // Detect ALL-CAPS remedy headings (not known organ headings or skip markers)
  const isAllCaps = /^[A-Z][A-Z0-9\s\-\.\(\)\,“”"’']{3,}$/.test(l) && l.length < 55 && !ALLEN_KNOWN_HEADS.has(l.toUpperCase()) && !ALLEN_SKIP_CAPS.has(l.toUpperCase()) && !l.startsWith('•');
  const looksLikeRemedyStart = isAllCaps && (
    resolveRemedy(l) !== null ||
    /^(Mental Generals|Physical Generals|Constitution|Head|Eyes|Mind|Digestion|Mentals)$/i.test(next1) ||
    /^(Mental Generals|Physical Generals|Constitution|Head|Eyes|Mind|Digestion|Mentals)$/i.test(next2) ||
    /^[A-Z][a-z]+(ceae|idae|ia|um|is|a)$/.test(next2)
  );

  if (looksLikeRemedyStart) {
    flushAllenChap();
    let subtitle = '';
    let family = '';
    let advance = 0;
    // Check next 1-2 lines before first bullet or organ section
    if (next1 && !next1.startsWith('•') && !ALLEN_KNOWN_HEADS.has(next1.toUpperCase()) && !/^[A-Z][A-Z\s]{4,}$/.test(next1)) {
      subtitle = next1;
      advance = 1;
      if (next2 && !next2.startsWith('•') && !ALLEN_KNOWN_HEADS.has(next2.toUpperCase()) && next2.length < 48 && !next2.includes('.')) {
        family = next2;
        advance = 2;
      }
    }
    curAllen = { heading: l.replace(/\d+$/, '').trim(), subtitle, family, sections: [] };
    if (subtitle || family) {
      curAllenSec = {
        heading: 'Overview',
        content: '',
        lines: [[subtitle, family ? `Family: ${family}` : ''].filter(Boolean).join(' • ')],
      };
    } else {
      curAllenSec = { heading: 'Keynotes', lines: [] };
    }
    i += advance;
    continue;
  }

  if (!curAllen) continue;

  // Organ / clinical section heading (Title Case short line without bullet and without trailing period)
  const isOrganHead = !l.startsWith('•') && /^[A-Z][A-Za-z\s\-\/]+$/.test(l) && l.length >= 3 && l.length <= 36 && !/[.:]$/.test(l) && (allenLines[i + 1]?.startsWith('•') || ALLEN_KNOWN_HEADS.has(l.toUpperCase()));
  if (isOrganHead) {
    flushAllenSec();
    curAllenSec = { heading: l, lines: [] };
  } else {
    if (!curAllenSec) curAllenSec = { heading: 'Keynotes', lines: [] };
    curAllenSec.lines.push(l);
  }
}
flushAllenChap();
console.log(`Allen's Keynotes extracted: ${allenChapters.length} unique chapters, ${allenFamilyById.size} family tags.`);

// =========================================================================
// 2. EXTRACT KENT'S LECTURES ON MATERIA MEDICA (~180 chapters)
// =========================================================================
console.log("Parsing Kent's Lectures on Materia Medica...");
const kentPages = await extractPdfPages(KENT_PDF);
const kentLines = [];
let kentStarted = false;
for (const p of kentPages) {
  if (p.page < 10) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || l === 'Lectures on Homoeopathic Materia Medica' || /^Page \d+$/.test(l)) continue;
    if (l.startsWith('Mise en page Copyright')) continue;
    if (l === 'Main') continue;
    if (l === 'LECTURES ON HOM OPATHIC MATERIA MEDICA') { kentStarted = true; kentLines.push('__KENT_CHAPTER_START__'); continue; }
    if (!kentStarted) continue;
    if (l === 'by JAMES TYLER KENT, A.M., M.D.' || l === 'Late Professor of Materia Medica in Hering College, Chicago.' || l === 'Presented by Dr Robert Séror') continue;
    kentLines.push(l);
  }
}

const kentChapters = [];
const seenKentIds = new Set();
let curKent = null;
let curKentSec = null;

function flushKentSec() {
  if (curKent && curKentSec && curKentSec.lines.length > 0) {
    const content = curKentSec.lines.join(' ').replace(/\s+/g, ' ').trim();
    if (content) curKent.sections.push({ heading: curKentSec.heading, content });
  }
  curKentSec = null;
}
function flushKentChap() {
  flushKentSec();
  if (curKent && curKent.sections.length > 0) {
    const rem = resolveRemedy(curKent.heading);
    if (rem && !seenKentIds.has(rem.id)) {
      seenKentIds.add(rem.id);
      kentChapters.push({
        remedyId: rem.id,
        heading: curKent.heading,
        sections: curKent.sections,
      });
    }
  }
}

for (let i = 0; i < kentLines.length; i++) {
  const l = kentLines[i];
  if (l === '__KENT_CHAPTER_START__') {
    flushKentChap();
    const title = kentLines[i + 1] || '';
    if (title && title !== '__KENT_CHAPTER_START__') {
      curKent = { heading: title.trim(), sections: [] };
      curKentSec = { heading: 'Lecture Overview', lines: [] };
      i += 1;
    } else {
      curKent = null;
    }
    continue;
  }
  if (!curKent) continue;
  // Detect section headings like "Introduction:", "Generals:", "Mind:", "Abdomen:"
  const secMatch = l.match(/^([A-Z][A-Za-z\s,&\-]{2,32}):\s*(.*)$/);
  if (secMatch) {
    flushKentSec();
    curKentSec = { heading: secMatch[1].trim(), lines: secMatch[2] ? [secMatch[2].trim()] : [] };
  } else {
    if (!curKentSec) curKentSec = { heading: 'Lecture', lines: [] };
    curKentSec.lines.push(l);
  }
}
flushKentChap();
console.log(`Kent's Materia Medica extracted: ${kentChapters.length} unique chapters.`);

// =========================================================================
// 3. EXTRACT NASH'S LEADERS IN HOMOEOPATHIC THERAPEUTICS (pp. 11..163)
// =========================================================================
console.log("Parsing Nash's Leaders...");
const nashPages = await extractPdfPages(NASH_PDF);
const nashLines = [];
for (const p of nashPages) {
  if (p.page < 11 || p.page > 163) continue;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('Leaders in Homoeopathic Therapeutics') || /^Page \d+$/.test(l)) continue;
    // Skip TOC Remedy grouping lines before "NUX VOMICA." on p. 11
    if (p.page === 11 && !nashLines.length && !l.startsWith('NUX VOMICA')) continue;
    nashLines.push(l);
  }
}

const nashChapters = [];
const seenNashIds = new Set();
let curNash = null;

function flushNash() {
  if (curNash && curNash.lines.length > 0) {
    const rem = resolveRemedy(curNash.heading);
    if (rem && !seenNashIds.has(rem.id)) {
      seenNashIds.add(rem.id);
      const text = curNash.lines.join(' ').replace(/\s+/g, ' ').trim();
      // Split long essay into ~1600-char readable clinical paragraphs for comfortable reading
      const paras = [];
      const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
      let chunk = '';
      for (const s of sentences) {
        if (chunk.length + s.length > 1400 && chunk.length > 300) {
          paras.push(chunk);
          chunk = s;
        } else {
          chunk = chunk ? chunk + ' ' + s : s;
        }
      }
      if (chunk) paras.push(chunk);
      nashChapters.push({
        remedyId: rem.id,
        heading: curNash.heading.replace(/\.$/, ''),
        sections: paras.map((p, idx) => ({
          heading: idx === 0 ? "Nash's Key Leaders" : `Clinical Note ${idx + 1}`,
          content: p,
        })),
      });
    }
  }
}

for (const l of nashLines) {
  // Exact ALL-CAPS remedy header line (ending with optional period, e.g. "NUX VOMICA." or "CONVALLARIA MAJALIS.")
  const isNashHead = /^[A-Z][A-Z\s\-\.\(\)]{2,45}\.?$/.test(l) && !/^(PART |CHAPTER |MODALITIES|\*+)$/.test(l) && resolveRemedy(l) !== null;
  if (isNashHead) {
    flushNash();
    curNash = { heading: l, lines: [] };
  } else if (curNash) {
    curNash.lines.push(l);
  }
}
flushNash();
console.log(`Nash's Leaders extracted: ${nashChapters.length} unique chapters.`);

// Write `study-mm.json.gz`
const studyMmPayload = {
  sources: {
    allen: "Keynotes and Characteristics of Leading Remedies (10th Ed.) — H. C. Allen, M.D.",
    kent: "Lectures on Homoeopathic Materia Medica (180 Remedies) — James Tyler Kent, M.D.",
    nash: "Leaders in Homoeopathic Therapeutics (4th Ed.) — E. B. Nash, M.D.",
  },
  allen: allenChapters,
  kent: kentChapters,
  nash: nashChapters,
};
fs.writeFileSync(OUT_STUDY_MM, zlib.gzipSync(JSON.stringify(studyMmPayload), { level: 6 }));
console.log(`Saved ${OUT_STUDY_MM} (${(fs.statSync(OUT_STUDY_MM).size / 1048576).toFixed(2)} MB)`);

// =========================================================================
// 4. EXTRACT BOERICKE CLINICAL REPERTORY (`boericke-rep.json.gz`)
// =========================================================================
console.log('Extracting standalone Boericke Clinical Repertory...');
const boerickePages = await extractPdfPages(BOERICKE_PDF);
let repStart = boerickePages.find((p) => p.text.includes('PART II -- CLINICAL REPERTORY'))?.page;
if (!repStart) throw new Error('Could not find PART II -- CLINICAL REPERTORY in unified PDF');

const repChapters = [];
const repRubrics = []; // [id, motherId, isMother, chapterId, fullpath, leafPath, childCount]
const repRr = {}; // rubricId -> [remedyId, grade, ...]

let chapSeq = 0;
let rubSeq = 1_000_000; // Disjoint ID space from Repertorium Publicum so clipboards can combine BOTH!
const abbrevLowerMap = new Map();
for (const r of rep.remedies) {
  abbrevLowerMap.set(r.abbrev.toLowerCase(), r.id);
  abbrevLowerMap.set(r.abbrev.replace(/\.$/, '').toLowerCase(), r.id);
}

// Common Boericke repertory abbreviation quirks -> OOREP abbrev
const REP_ABBREV_ALIASES = {
  'acon': 'Acon.', 'aesc': 'Aesc.', 'aeth': 'Aeth.', 'agar': 'Agar.', 'ail': 'Ail.',
  'am-c': 'Am-c.', 'am. c': 'Am-c.', 'am. m': 'Am-m.', 'am-m': 'Am-m.', 'am-br': 'Am-br.', 'am. br': 'Am-br.',
  'ambra': 'Ambr.', 'anac': 'Anac.', 'ant-c': 'Ant-c.', 'ant. c': 'Ant-c.', 'ant-t': 'Ant-t.', 'ant. t': 'Ant-t.',
  'apis': 'Apis', 'apoc': 'Apoc.', 'arg-n': 'Arg-n.', 'arg. n': 'Arg-n.', 'arg-m': 'Arg-m.', 'arg. m': 'Arg-m.',
  'arn': 'Arn.', 'ars': 'Ars.', 'ars-i': 'Ars-i.', 'ars. iod': 'Ars-i.', 'aur': 'Aur.', 'aur-m': 'Aur-m.', 'aur. m': 'Aur-m.',
  'bapt': 'Bapt.', 'bar-c': 'Bar-c.', 'bar. c': 'Bar-c.', 'bar-m': 'Bar-m.', 'bar. m': 'Bar-m.',
  'bell': 'Bell.', 'berb': 'Berb.', 'berb. v': 'Berb.', 'bor': 'Borx.', 'bov': 'Bov.', 'brom': 'Brom.', 'bry': 'Bry.',
  'cact': 'Cact.', 'calc': 'Calc.', 'calc. c': 'Calc.', 'calc. p': 'Calc-p.', 'calc. fl': 'Calc-f.', 'calc. f': 'Calc-f.', 'calc. s': 'Calc-s.',
  'camph': 'Camph.', 'can. ind': 'Cann-i.', 'can. s': 'Cann-s.', 'canth': 'Canth.', 'caps': 'Caps.',
  'carbo an': 'Carb-an.', 'carbo. an': 'Carb-an.', 'carbo v': 'Carb-v.', 'carb. ac': 'Carb-ac.',
  'caul': 'Caul.', 'caust': 'Caust.', 'cepa': 'All-c.', 'cham': 'Cham.', 'chel': 'Chel.',
  'chin. s': 'Chin-s.', 'cic': 'Cic.', 'cim': 'Cimic.', 'cina': 'Cina', 'cinch': 'Chin.',
  'clem': 'Clem.', 'coca': 'Coca', 'cocc': 'Cocc.', 'coff': 'Coff.', 'col': 'Coloc.', 'colch': 'Colch.', 'con': 'Con.',
  'croc': 'Croc.', 'crot': 'Crot-h.', 'crot. t': 'Crot-t.', 'cupr': 'Cupr.', 'cupr. m': 'Cupr.', 'cycl': 'Cycl.',
  'dig': 'Dig.', 'diosc': 'Dios.', 'dros': 'Dros.', 'dulc': 'Dulc.',
  'eup. perf': 'Eup-per.', 'euphras': 'Euphr.', 'ferr': 'Ferr.', 'ferr. m': 'Ferr.', 'ferr. p': 'Ferr-p.',
  'fluor. ac': 'Fl-ac.', 'gels': 'Gels.', 'glon': 'Glon.', 'graph': 'Graph.', 'guaiac': 'Guai.',
  'ham': 'Ham.', 'helleb': 'Hell.', 'helon': 'Helon.', 'hep': 'Hep.', 'hydr': 'Hydr.', 'hyos': 'Hyos.', 'hyper': 'Hyper.',
  'ign': 'Ign.', 'iod': 'Iod.', 'ipec': 'Ip.', 'kali bich': 'Kali-bi.', 'kali br': 'Kali-br.', 'kali c': 'Kali-c.',
  'kali iod': 'Kali-i.', 'kali m': 'Kali-m.', 'kali p': 'Kali-p.', 'kali s': 'Kali-s.', 'kal': 'Kalm.', 'kreos': 'Kreos.',
  'lac c': 'Lac-c.', 'lach': 'Lach.', 'laur': 'Laur.', 'led': 'Led.', 'lil. t': 'Lil-t.', 'lyc': 'Lyc.',
  'mag. c': 'Mag-c.', 'mag. m': 'Mag-m.', 'mag. p': 'Mag-p.', 'med': 'Med.', 'merc': 'Merc.', 'merc. c': 'Merc-c.',
  'mez': 'Mez.', 'mosch': 'Mosch.', 'mur. ac': 'Mur-ac.', 'naja': 'Naja', 'nat. c': 'Nat-c.', 'nat. m': 'Nat-m.',
  'nat. p': 'Nat-p.', 'nat. s': 'Nat-s.', 'nit. ac': 'Nit-ac.', 'nux m': 'Nux-m.', 'nux v': 'Nux-v.',
  'oenanthe': 'Oena.', 'op': 'Op.', 'ox. ac': 'Ox-ac.', 'petrol': 'Petr.', 'phos': 'Phos.', 'phos. ac': 'Ph-ac.',
  'phyt': 'Phyt.', 'picr. ac': 'Pic-ac.', 'plat': 'Plat.', 'plumb': 'Plb.', 'plumb. m': 'Plb.', 'pod': 'Podo.',
  'psor': 'Psor.', 'puls': 'Puls.', 'pyr': 'Pyrog.', 'ran. b': 'Ran-b.', 'rhod': 'Rhod.', 'rhus t': 'Rhus-t.',
  'ruta': 'Ruta', 'sabad': 'Sabad.', 'sab': 'Sabin.', 'sang': 'Sang.', 'sars': 'Sars.', 'sec': 'Sec.',
  'selen': 'Sel.', 'sep': 'Sep.', 'sil': 'Sil.', 'spig': 'Spig.', 'spong': 'Spong.', 'stann': 'Stann.',
  'staph': 'Staph.', 'stram': 'Stram.', 'strych': 'Stry.', 'sul': 'Sulph.', 'sul. ac': 'Sul-ac.',
  'syph': 'Syph.', 'tab': 'Tab.', 'tar. h': 'Tarent.', 'tereb': 'Ter.', 'thuya': 'Thuj.', 'tub': 'Tub.',
  'val': 'Valer.', 'ver. a': 'Verat.', 'ver. v': 'Verat-v.', 'zinc': 'Zinc.', 'zinc. m': 'Zinc.',
};
for (const [alias, targetAbbrev] of Object.entries(REP_ABBREV_ALIASES)) {
  const id = abbrevLowerMap.get(targetAbbrev.toLowerCase());
  if (id) abbrevLowerMap.set(alias, id);
}

const KNOWN_BOERICKE_CHAPS = new Set([
  'MIND', 'HEAD', 'EYES', 'EARS', 'NOSE', 'FACE', 'MOUTH', 'TONGUE', 'TASTE', 'GUMS',
  'TEETH', 'THROAT', 'STOMACH', 'ABDOMEN', 'URINARY SYSTEM', 'MALE SEXUAL SYSTEM',
  'FEMALE SEXUAL SYSTEM', 'CIRCULATORY SYSTEM', 'LOCOMOTOR SYSTEM', 'RESPIRATORY SYSTEM',
  'SKIN', 'FEVER', 'NERVOUS SYSTEM', 'GENERALITIES', 'MODALITIES',
]);

let curRepChap = null;
let curMotherTuple = null;
const motherChildCounts = new Map();

for (let pIdx = repStart; pIdx < boerickePages.length; pIdx++) {
  const lines = boerickePages[pIdx].text.split('\n').map((s) => s.trim()).filter(Boolean);
  const headerLine = lines.find((ln) => ln.includes('Part II -- Repertory: '));
  const mHdr = headerLine ? headerLine.match(/Part II -- Repertory:\s*([A-Z\s]+)/) : null;
  const pageChap = mHdr ? mHdr[1].trim() : '';
  for (const l of lines) {
    if (l.startsWith("Boericke's New Manual") || l.includes('Part II -- Repertory:') || /^Page \d+$/.test(l)) continue;
    if (pageChap && l === pageChap && KNOWN_BOERICKE_CHAPS.has(l) && (!curRepChap || curRepChap.name.toUpperCase() !== l)) {
      chapSeq += 1;
      const chapName = l.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
      curRepChap = { id: chapSeq, name: chapName };
      repChapters.push(curRepChap);
      curMotherTuple = null;
      continue;
    }
    if (!curRepChap) continue;
    if (/^[A-Z][A-Z0-9\s,\-\(\)\*&\/\.'\[\]]{2,}$/.test(l) && !l.includes('--')) {
      if (l.includes('*') && l.length > 45) continue; // skip index banner line
      const cleanSub = l.replace(/\s+/g, ' ').trim();
      rubSeq += 1;
      const t = [rubSeq, -1, 1, curRepChap.id, `${curRepChap.name}, ${cleanSub}`, cleanSub, 0];
      repRubrics.push(t);
      curMotherTuple = t;
      continue;
    }
    const sep = l.indexOf(' -- ');
    if (sep > 0) {
      const rubText = l.slice(0, sep).trim();
      const remStr = l.slice(sep + 4).trim();
      const remIds = [];
      const seenHere = new Set();
      for (const tok of remStr.split(',')) {
        const cleanTok = tok.replace(/\.$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
        const rid = abbrevLowerMap.get(cleanTok);
        if (rid && !seenHere.has(rid)) {
          seenHere.add(rid);
          remIds.push(rid, 1); // Verified plain Boericke Clinical Repertory entry
        }
      }
      rubSeq += 1;
      const motherId = curMotherTuple ? curMotherTuple[0] : -1;
      const fullPath = curMotherTuple ? `${curMotherTuple[4]}, ${rubText}` : `${curRepChap.name}, ${rubText}`;
      const t = [rubSeq, motherId, 0, curRepChap.id, fullPath, rubText, 0];
      repRubrics.push(t);
      if (remIds.length > 0) repRr[String(rubSeq)] = remIds;
      if (curMotherTuple) curMotherTuple[6] += 1;
    }
  }
}

const boerickeRepPayload = {
  source: 'Boericke Clinical Repertory (9th Ed., Oscar E. Boericke, M.D.)',
  chapters: repChapters,
  remedies: rep.remedies,
  rubrics: repRubrics,
  rr: repRr,
};
fs.writeFileSync(OUT_BOERICKE_REP, zlib.gzipSync(JSON.stringify(boerickeRepPayload), { level: 6 }));
console.log(`Saved ${OUT_BOERICKE_REP}: ${repChapters.length} chapters, ${repRubrics.length} rubrics, ${Object.keys(repRr).length} mapped rubrics.`);

// =========================================================================
// 5. BUILD VERIFIED KINGDOM & FAMILY TAXONOMY (`remedy-taxonomy.json.gz`)
// =========================================================================
// Strictly deterministic rules combining Allen's verified botanical/zoological Natural Order headers + canonical Latin binomials/pharmacopoeial salt groups.
const NOSODE_RE = /\b(psorinum|medorrhinum|syphilinum|tuberculinum|bacillinum|carcinosin|carcinosinum|pyrogenium|lyssinum|hydrophobinum|variolinum|vaccininum|malandrinum|pertussinum|diphtherinum|anthracinum|morbillinum|parotidinum|scarlatinum|influenzinum|staphylococcin|streptococcin|pneumococcin|bacillus|dysenteriae|gaertner|morgan|proteus|sycotic|mutabile|faecalis|pyocyaneus|hippozaeninum|mallein|amygdalae|avium|bovinum)\b/i;
const SARCODE_RE = /\b(thyroidinum|thyreoidinum|adrenalinum|adrenalin|epinephrine|insulinum|insulin|pituitaria|pituitrin|pancreatin|pepsinum|fel tauri|lecithin|lecithinum|cholesterinum|oophorinum|ovininum|orchi|testis|placenta|histaminum|serotonin|cortisone|urea)\b/i;
const IMPONDERABILIA_RE = /\b(x-ray|radium|magnetis|electricitas|galvanismus|sol\b|luna\b|positron|ultraviolet)\b/i;

const ANIMAL_RULES = [
  [/\b(lachesis|crotalus|naja|elaps|vipera|bothrops|cenchris|bungarus|cobra|hydrus)\b/i, 'Ophidia (Snakes)'],
  [/\b(tarentula|tarantula|mygale|aranea|theridion|latrodectus|diadema|tela aranearum)\b/i, 'Arachnida (Spiders)'],
  [/\b(apis|cantharis|formica|coccus cacti|blatta|vespa|cimex|pulex|pediculus|bombyx|musca|culex|aphis|culex)\b/i, 'Insecta (Insects)'],
  [/\b(sepia|murex|calcarea ostrearum|asterias|spongia|corallium|badiaga|ostrea)\b/i, 'Marine / Mollusca'],
  [/\b(lac caninum|lac vaccinum|lac defloratum|lac felinum|lac humanum|lac leoninum|lac caprinum|lac delphinum)\b/i, 'Lac (Mammalian Milk)'],
  [/\b(bufo|rana\b|salamandra|triton)\b/i, 'Amphibia'],
  [/\b(moschus|castoreum|ambra grisea|mephitis|fel|carbo animalis|castor equi|oleum jecoris|doryphora|scorpio|cervus|hippomanes|calcarea phosphorica?)\b/i, 'Animal Product / Secretion'],
];

const MINERAL_GROUP_RULES = [
  [/\b(kalium|kali )\b/i, 'Kalium Salts'],
  [/\b(natrium|natrum )\b/i, 'Natrum Salts'],
  [/\b(calcarea)\b/i, 'Calcarea Salts'],
  [/\b(magnesium|magnesia)\b/i, 'Magnesium Salts'],
  [/\b(ammonium|ammonia|ammoniacum gummi)\b/i, 'Ammonium Salts'],
  [/\b(baryta|barium)\b/i, 'Baryta Salts'],
  [/\b(mercurius|mercuric|cinnabaris|aethiops)\b/i, 'Mercurius Compounds'],
  [/\b(ferrum)\b/i, 'Ferrum Compounds'],
  [/\b(aurum|platinum|argentum|cuprum|plumbum|zincum|stannum|cadmium|iridium|indium|palladium|osmium|chromium|niccolum|cobaltum|manganum|thallium|vanadium|titanium|aluminium|alumina|alumen|bismuthum|antimonium|stibium)\b/i, 'Metals & Alloys'],
  [/\b(acidum|muriatic|nitric|phosphoric|sulphuric|fluoric|hydrocyanic|carbolic|picric|acetic|benzoic|oxalic|boric|salicylic|citric|lactic|sarcolactic|hippuric|uric|formic|chromicum|gallicum|hydrobromicum)\b/i, 'Acids'],
  [/\b(bromium|bromum|iodum|iodium|chlorum|fluorum)\b/i, 'Halogens'],
  [/\b(arsenicum|phosphorus|sulphur|selenium|tellurium|carbo vegetabilis|carbo animalis|graphites|carboneum|petroleum|silicea|causticum|hepar sulphuris|strontium|lithium|lapis albus|borax|radium bromatum)\b/i, 'Minerals & Metalloids'],
];

const PLANT_FAMILY_RULES = [
  [/\b(aconitum|cimicifuga|actaea|pulsatilla|clematis|staphysagria|helleborus|ranunculus|hydrastis|adonis|paeonia|aquilegia|caltha|delphinium|nigella)\b/i, 'Ranunculaceae'],
  [/\b(belladonna|hyoscyamus|stramonium|capsicum|dulcamara|tabacum|solanum|lycopersicum|mandragora|scopolia|physalis|duboisia)\b/i, 'Solanaceae'],
  [/\b(arnica|chamomilla|cina|calendula|eupatorium|taraxacum|abrotanum|absinthium|millefolium|erigeron|lappa|senecio|solidago|ambrosia|carduus|gnaphalium|wyethia|grindelia|helianthus|inula|bellis|pyrethrum|tanacetum|artemisia)\b/i, 'Compositae (Asteraceae)'],
  [/\b(nux vomica|ignatia|gelsemium|spigelia|curare|hoang|brucea|upas)\b/i, 'Loganiaceae'],
  [/\b(allium|aloe|colchicum|lilium|sabadilla|sarsaparilla|squilla|veratrum|helonias|trillium|convallaria|paridis|paris quadrifolia|yucca|asparagi|aspargus)\b/i, 'Liliaceae / Melanthaceae'],
  [/\b(conium|aethusa|cicuta|asafoetida|oenanthe|petroselinum|phellandrium|apium|sumbul|hydrocotyle|zizia|eryngium|fucus?)\b/i, 'Umbelliferae (Apiaceae)'],
  [/\b(anacardium|rhus toxicodendron|rhus venenata|rhus aromatica|rhus glabra|comocladia|mangifera)\b/i, 'Anacardiaceae'],
  [/\b(opium|chelidonium|sanguinaria|argemone|corydalis|fumaria|papaver)\b/i, 'Papaveraceae'],
  [/\b(bryonia|colocynthis|elaterium|momordica|cucurbita)\b/i, 'Cucurbitaceae'],
  [/\b(cinchona|china|coffea|ipecacuanha|mitchella|galium)\b/i, 'Rubiaceae'],
  [/\b(digitalis|euphrasia|gratiola|leptandra|verbascum|linaria|scrophularia)\b/i, 'Scrophulariaceae'],
  [/\b(thuja|sabina|abies|pinus|juniperus|cupressus|taxus|larix)\b/i, 'Coniferae (Cupressaceae/Pinaceae)'],
  [/\b(croton|ricinus|stilingia|stillingia|euphorbia|jatropha|mercurialis|mancinella|acalypha|hura)\b/i, 'Euphorbiaceae'],
  [/\b(cocculus|pareira|menispermum|berberis|caulophyllum|podophyllum)\b/i, 'Berberidaceae / Menispermaceae'],
  [/\b(apocynum|oleander|strophanthus|vinca|aspidosperma|rauwolfia)\b/i, 'Apocynaceae'],
  [/\b(baptisia|physostigma|lathyrus|melilotus|robinia|indigo|senna|copaiva|balsamum|cytisus|phaseolus|trifolium)\b/i, 'Leguminosae (Fabaceae)'],
  [/\b(lycopus|mentha|origanum|rosmarinus|salvia|scutellaria|teucrium|thymus|stachys|collinsonia|hederacea|glechoma|lamium)\b/i, 'Labiatae (Lamiaceae)'],
  [/\b(crocus|iris)\b/i, 'Iridaceae'],
  [/\b(hamamelis|ruta|pilocarpus|jaborandi|ptelea|xanthoxylum|angustura|citri|limonum)\b/i, 'Rutaceae / Hamamelidaceae'],
  [/\b(secale|agaricus|bovista|ustilago)\b/i, 'Fungi (Fungal Kingdom)'],
  [/\b(lycopodium|filix|equisetum)\b/i, 'Pteridophytes (Ferns/Clubmosses)'],
  [/\b(cannabis|humulus|urtica|ficus|morus)\b/i, 'Cannabaceae / Urticaceae'],
  [/\b(hypericum|camphora|cinnamomum|laurus|sassafras|mezereum|cistus|drosera|viola|kalmia|ledum|rhododendron|gaultheria|arbutus|epigaea|uva ursi|phytolacca|rheum|rumex|polygonum|fagopyrum|coca|guarana|thea|stramonium?|aesculus|cyclamen|anagallis|primula|crataegus|prunus|laurocerasus|amygdalus|rosa|spiraea|fragaria|geum|krameria|cactus|cereus|anhalonium|aralia|ginseng|hedera|sambucus|viburnum|valeriana|lobelia|spigelia?|plantago|sticta|cetraria|verbena|passiflora|myrica|juglans|quercus|salix|populus|guaiacum|tribulus|geranium|linum|pyrus|malus)\b/i, 'Plant (Botanical)'],
];

function cleanAllenFamily(rawFam) {
  if (!rawFam) return null;
  const f = rawFam.trim();
  // Skip truncated chemical formulas or generic placeholders like "As", "Hg", "NaCl", "2NH", "AgO, NO", "The Element"
  if (/^(The Element|The Metal|Pure Silver|A Volatile Oil|A Sarcode)$/i.test(f)) return null;
  if (/^[0-9]*[A-Z][a-z]?(?:[A-Z0-9,\s\(\)]{0,10})$/.test(f) && !/^(Spongia|Labiatae|Lineae|Fungi|Acids)$/i.test(f)) return null;
  if (f === 'Campositae') return 'Compositae';
  if (f === 'Leguminoseae') return 'Leguminosae';
  return f;
}

const taxonomyMap = {};
const kingdomCounts = {};
for (const r of rep.remedies) {
  const full = `${r.name} ${r.alt}`.toLowerCase();
  const allenFam = cleanAllenFamily(allenFamilyById.get(r.id));
  let kingdom = null;
  let family = null;
  let source = null;

  if (IMPONDERABILIA_RE.test(full)) {
    kingdom = 'Imponderabilia';
    family = 'Radiation / Magnetic / Physical';
    source = 'Classical Homeopathic Classification';
  } else if (NOSODE_RE.test(full)) {
    kingdom = 'Nosode';
    family = 'Clinical / Bowel Nosode';
    source = 'Classical Homeopathic Classification';
  } else if (SARCODE_RE.test(full)) {
    kingdom = 'Sarcode';
    family = 'Biological Secretion / Organotherapy';
    source = 'Classical Homeopathic Classification';
  } else {
    for (const [re, fam] of ANIMAL_RULES) {
      if (re.test(full)) {
        kingdom = 'Animal';
        family = (allenFam && /(idae|mollusca|radiata|spongia|apium)/i.test(allenFam)) ? allenFam : fam;
        source = allenFam ? "Allen's Keynotes + Zoological Classification" : 'Classical Zoological Classification';
        break;
      }
    }
  }

  if (!kingdom) {
    for (const [re, fam] of MINERAL_GROUP_RULES) {
      if (re.test(full)) {
        kingdom = 'Mineral';
        family = fam;
        source = 'Pharmacopoeial Mineral/Chemical Group';
        break;
      }
    }
  }

  if (!kingdom && allenFam) {
    if (/nosode/i.test(allenFam)) kingdom = 'Nosode';
    else if (/animal|ophidia|arachnid|araneideae|insect|mollusc|radiata|cantharideae|spongia/i.test(allenFam)) kingdom = 'Animal';
    else if (/mineral|metal|acid|salt|chemical|anthracite|silicic|calcium/i.test(allenFam)) kingdom = 'Mineral';
    else if (/fungi|corn-smut/i.test(allenFam)) kingdom = 'Fungi';
    else kingdom = 'Plant';
    family = allenFam;
    source = "Allen's Keynotes (Subtitle)";
  }

  if (!kingdom) {
    for (const [re, fam] of PLANT_FAMILY_RULES) {
      if (re.test(full)) {
        kingdom = fam === 'Fungi (Fungal Kingdom)' ? 'Fungi' : 'Plant';
        family = fam;
        source = 'Botanical Taxonomy';
        break;
      }
    }
  }

  if (kingdom) {
    taxonomyMap[r.id] = { kingdom, family: family || kingdom, source };
    kingdomCounts[kingdom] = (kingdomCounts[kingdom] || 0) + 1;
  }
}

fs.writeFileSync(OUT_TAXONOMY, zlib.gzipSync(JSON.stringify({ entries: taxonomyMap }), { level: 6 }));
console.log(`Saved ${OUT_TAXONOMY}: classified ${Object.keys(taxonomyMap).length}/${rep.remedies.length} remedies.`);
console.log('Kingdom breakdown:', kingdomCounts);
