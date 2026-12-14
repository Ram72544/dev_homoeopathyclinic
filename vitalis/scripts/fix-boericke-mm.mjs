import fs from 'node:fs';
import zlib from 'node:zlib';

const MM_ORIG_PATH = 'reference-books/boericke-mm.original.json.gz';
const MM_PATH = 'vitalis/data/runtime/boericke-mm.json.gz';
const REP_PATH = 'vitalis/data/etl/repertory-publicum.json.gz';

const mm = JSON.parse(zlib.gunzipSync(fs.readFileSync(MM_ORIG_PATH)).toString('utf8'));
const rep = JSON.parse(zlib.gunzipSync(fs.readFileSync(REP_PATH)).toString('utf8'));

// Exact verified text cleanups derived from comparing workspace PDF & Celtic Boar 9th Ed PDF
const TEXT_FIXES = [
  [/>From\b/g, 'From'],
  [/\bAmbergis\b/g, 'Ambergris'],
  [/\bAndalasite\b/g, 'Andalusite'],
  [/\bPictrate\b/g, 'Picrate'],
  [/\bCloride of Potassium\b/g, 'Chloride of Potassium'],
  [/\bLOLEUM TEMULENTUM\b/g, 'LOLIUM TEMULENTUM'],
  [/\bXANTOXYLUM FRAXINEUM\b/g, 'XANTHOXYLUM FRAXINEUM'],
  [/\bXANTOXYLUM\b/g, 'XANTHOXYLUM'],
  [/\bOttawa,\s*I11\b/g, 'Ottawa, Ill.'],
  [/\bK clo\.\s*3\b/g, 'KClO3'],
  [/\bhperchlorhydria\b/g, 'hyperchlorhydria'],
  [/\bThe does is important\b/g, 'The dose is important'],
  [/\bFrequent desire tu urinate\b/g, 'Frequent desire to urinate'],
  [/\bChrysanhemum\b/g, 'Chrysanthemum'],
  [/\bVirburnum\b/g, 'Viburnum'],
  [/\bSalycyl\b/g, 'Salicyl'],
  [/\bVioia tric\b/g, 'Viola tric'],
  [/\bRigitidy\b/g, 'Rigidity'],
  [/\bperenchymatous\b/g, 'parenchymatous'],
  [/\bother-omatous\b/g, 'atheromatous'],
  [/\bparenchrymatous\b/g, 'parenchymatous'],
  [/\btoo foot\b/g, 'to foot'],
  [/\b188\s*\)/g, '188)'],
];

function cleanText(s) {
  let out = String(s || '');
  for (const [re, repStr] of TEXT_FIXES) {
    out = out.replace(re, repStr);
  }
  return out;
}

// 1. Split merged chapter 1289 (JUNIPERUS COMMUNIS + JUSTICIA ADHATODA) & remove broken 610 ('None')
const c1289 = mm.chapters.find((c) => c.remedyId === 1289);
const c610 = mm.chapters.find((c) => c.remedyId === 610 && c.heading === 'None');
if (!c1289 || !c610) {
  throw new Error('Expected merged 1289 and headless 610 chapters not found; already cleaned?');
}

const juniperusSections = c1289.sections.slice(0, 5);
const justiciaIntro = c1289.sections[5];
if (!justiciaIntro || justiciaIntro.heading !== 'JUSTICIA ADHATODA') {
  throw new Error('Unexpected split index in chapter 1289');
}
const justiciaSections = [justiciaIntro, ...c610.sections];

const newChapters = [];
for (const ch of mm.chapters) {
  if (ch.remedyId === 610 && ch.heading === 'None') {
    // Replace headless 610 with unified JUSTICIA ADHATODA right where it belongs (or replace 1289 cleanly)
    continue;
  }
  if (ch.remedyId === 1289) {
    newChapters.push({
      remedyId: 1289,
      heading: 'JUNIPERUS COMMUNIS',
      sections: juniperusSections,
    });
    newChapters.push({
      remedyId: 610,
      heading: 'JUSTICIA ADHATODA',
      sections: justiciaSections,
    });
    continue;
  }

  let fixedId = ch.remedyId;
  if (ch.heading === 'LACTICUM ACIDUM') fixedId = 647;
  if (ch.heading === 'SARCOLACTICUM ACIDUM') fixedId = 1010;
  if (ch.heading === 'IRIDIUM METALLICUM') fixedId = 590;
  if (ch.heading === 'RADIUM BROMATUM') fixedId = 956;
  if (ch.heading === 'HIPPURICUM ACIDUM') fixedId = 1912;
  if (ch.heading === 'PHYSALIS ALKEKENGI') fixedId = 1054;

  newChapters.push({
    remedyId: fixedId,
    heading: cleanText(ch.heading),
    sections: ch.sections.map((sec) => ({
      ...sec,
      heading: cleanText(sec.heading),
      content: cleanText(sec.content),
    })),
  });
}

// Clean the newly inserted Juniperus and Justicia sections as well
for (const ch of newChapters) {
  if (ch.remedyId === 1289 || ch.remedyId === 610) {
    ch.heading = cleanText(ch.heading);
    ch.sections = ch.sections.map((sec) => ({
      ...sec,
      heading: cleanText(sec.heading),
      content: cleanText(sec.content),
    }));
  }
}

// Validate invariants before writing
const seenIds = new Set();
const seenHeadings = new Set();
const repById = new Map(rep.remedies.map((r) => [r.id, r]));

for (const ch of newChapters) {
  if (!ch.remedyId || ch.remedyId <= 0) throw new Error(`Invalid remedyId: ${ch.remedyId}`);
  if (!ch.heading || ch.heading === 'None') throw new Error(`Invalid heading: ${ch.heading}`);
  if (seenIds.has(ch.remedyId)) throw new Error(`Duplicate remedyId: ${ch.remedyId} (${ch.heading})`);
  if (seenHeadings.has(ch.heading)) throw new Error(`Duplicate heading: ${ch.heading}`);
  if (!repById.has(ch.remedyId)) throw new Error(`Unknown remedyId not in repertory: ${ch.remedyId}`);
  seenIds.add(ch.remedyId);
  seenHeadings.add(ch.heading);
}

const output = {
  source: 'Pocket Manual of Homoeopathic Materia Medica (9th Edition, Deduplicated & Verified) — William Boericke, M.D.',
  chapters: newChapters,
};

fs.writeFileSync(MM_PATH, zlib.gzipSync(JSON.stringify(output), { level: 9 }));

console.log(`Updated ${MM_PATH}:`);
console.log(`  Total unique chapters: ${newChapters.length}`);
console.log(`  Unique remedyIds: ${seenIds.size}`);
console.log(`  Unique headings: ${seenHeadings.size}`);
console.log(`  Sample fixes verified:`);
for (const id of [1289, 610, 647, 1010, 590, 956, 1912, 1054, 7, 579, 215, 1153, 887]) {
  const ch = newChapters.find((c) => c.remedyId === id);
  const r = repById.get(id);
  console.log(`    id=${id} (${r?.abbrev} / ${r?.name}) -> MM="${ch?.heading || 'NONE'}" (${ch?.sections.length || 0} sections)`);
}
