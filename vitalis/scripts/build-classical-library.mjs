/**
 * Classical Public-Domain Materia Medica & Therapeutics Builder for Vitalis
 *
 * Parses public-domain HTML & Archive.org plain-text books from /tmp/vitalis-pd-sources/:
 *   1) J.H. Clarke - Dictionary of Practical Materia Medica (homeoint.org/clarke HTML)
 *   2) C. Hering   - Condensed Materia Medica (homeoint.org/books1/heringcondensed HTML)
 *   3) S. Hahnemann - Chronic Diseases (HTML) + Materia Medica Pura Vols 1 & 2 (Archive.org TXT)
 *   4) C.M. Boger  - Synoptic Key Materia Medica portion + relationships (homeoint.org/books2/bogersyn HTML)
 *   5) E.A. Farrington - Clinical Materia Medica (Archive.org TXT)
 *   6) J.H. Clarke - The Prescriber (homeoint.org/books1/clarkeprescriber HTML -> philosophy-corpus.json.gz)
 *
 * Emits:
 *   - /tmp/vitalis-pd-sources/licensed-json/classical-mm.licensed.json
 *   - data/repertory/classical-mm.json.gz
 *   - updates data/repertory/philosophy-corpus.json.gz (adds clarke-prescriber entries, deduplicated)
 *   - updates data/repertory/remedy-relations.json.gz (merges Boger complementary/antagonistic pairs)
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { createRemedyResolver, decodeHtmlEntities, stripHtmlToText } from './lib/remedy-resolver.mjs';

const WORK_DIR = process.cwd();
const PD_ROOT = '/tmp/vitalis-pd-sources';
const OUT_MM_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/classical-mm.json.gz');
const OUT_MM_JSON = path.join(PD_ROOT, 'licensed-json/classical-mm.licensed.json');
const PHIL_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/philosophy-corpus.json.gz');
const REL_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/remedy-relations.json.gz');

const resolver = createRemedyResolver(WORK_DIR);

function cleanTextLines(s) {
  return decodeHtmlEntities(String(s || ''))
    .replace(/\r/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function resolveFromHeadingAndFilename(heading, filename = '') {
  const cleanHead = cleanTextLines(heading).replace(/\.$/, '').trim();
  const stem = filename.replace(/\.html?$/i, '').replace(/_/g, '-');
  return (
    resolver.resolve(cleanHead) ||
    resolver.resolve(cleanHead.split(/\s*[,(\-]\s*/)[0]) ||
    resolver.resolve(stem) ||
    null
  );
}

// ============================================================================
// 1. J.H. Clarke - Dictionary of Practical Materia Medica
// ============================================================================
function parseClarkeDictionary() {
  const dir = path.join(PD_ROOT, 'html/clarke');
  const files = fs.readdirSync(dir).filter((f) => /\.htm$/i.test(f)).sort();
  const chaptersByRemId = new Map();

  for (const f of files) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8');
    // Extract remedy title: <font size="5" color="#800000">\s*<p align="CENTER">TITLE</p>
    const titleM = html.match(/<font[^>]*size\s*=\s*["']?5["']?[^>]*color\s*=\s*["']?#800000["']?[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i)
      || html.match(/<title>([^<-]+)/i);
    const title = titleM ? stripHtmlToText(titleM[1]).replace(/\.\s*$/, '').trim() : f.replace(/\.htm$/i, '');
    if (!title || /main page|preface|index/i.test(title)) continue;

    const rem = resolveFromHeadingAndFilename(title, f);
    if (!rem) continue;

    // Split sections on red headings inside blockquote: Clinical., Characteristics., Relations., 1. Mind., etc.
    const bodyMatch = html.match(/<\/font>\s*<p[^>]*align\s*=\s*["']?CENTER["']?[^>]*>[\s\S]*?<\/p>([\s\S]*)$/i);
    const bodyHtml = bodyMatch ? bodyMatch[1] : html;
    const secRe = /<font[^>]*color\s*=\s*["']?#ff0000["']?[^>]*>\s*<p[^>]*>([\s\S]*?)<\/font>/gi;
    const markers = [];
    let sm;
    while ((sm = secRe.exec(bodyHtml)) !== null) {
      const h = stripHtmlToText(sm[1]).replace(/[.\s—\u2500-]+$/, '').trim();
      if (h && h.length < 70 && !/Médi-T/i.test(h)) {
        markers.push({ heading: h, start: sm.index, end: secRe.lastIndex });
      }
    }

    const sections = [];
    // Subtitle / botanical & source intro
    if (markers.length > 0) {
      const intro = cleanTextLines(stripHtmlToText(bodyHtml.slice(0, markers[0].start)));
      if (intro && intro.length > 20 && !intro.includes('Presented by Médi-T')) {
        sections.push({ heading: 'Natural Order & Preparation', content: intro.slice(0, 1200) });
      }
    }
    for (let i = 0; i < markers.length; i++) {
      const endPos = i + 1 < markers.length ? markers[i + 1].start : bodyHtml.length;
      const chunk = cleanTextLines(stripHtmlToText(bodyHtml.slice(markers[i].end, endPos)))
        .replace(/^Copyright.*$/gim, '')
        .trim();
      if (chunk && chunk.length > 5) {
        sections.push({ heading: markers[i].heading, content: chunk });
      }
    }
    if (sections.length === 0) continue;
    if (!chaptersByRemId.has(rem.id)) {
      chaptersByRemId.set(rem.id, {
        remedyId: rem.id,
        heading: title,
        sections,
      });
    }
  }
  return [...chaptersByRemId.values()];
}

// ============================================================================
// 2. Constantine Hering - Condensed Materia Medica
// ============================================================================
function parseHeringCondensed() {
  const dir = path.join(PD_ROOT, 'html/heringcondensed');
  const files = fs.readdirSync(dir).filter((f) => /\.htm$/i.test(f)).sort();
  const chaptersByRemId = new Map();

  for (const f of files) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8');
    const titleM = html.match(/<font[^>]*size\s*=\s*["']?5["']?[^>]*color\s*=\s*["']?#ff0000["']?[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)(?:<br|<\/p>)/i)
      || html.match(/<title>([^.-]+)/i);
    const title = titleM ? stripHtmlToText(titleM[1]).replace(/\.\s*$/, '').trim() : f.replace(/\.htm$/i, '');
    if (!title || /condensed materia medica/i.test(title)) continue;

    const abbrevM = html.match(/\[([A-Za-z0-9.-]+)\]/);
    const rem =
      resolveFromHeadingAndFilename(title, f) ||
      (abbrevM ? resolver.resolve(abbrevM[1]) : null);
    if (!rem) continue;

    const secRe = /<a\s+name\s*=\s*["']?\d+["']?\s*><\/a>(?:&nbsp;|\s|<br>)*(\[\d+\]\s*[^<\n]+)/gi;
    const markers = [];
    let sm;
    while ((sm = secRe.exec(html)) !== null) {
      const h = decodeHtmlEntities(sm[1]).replace(/\.$/, '').trim();
      markers.push({ heading: h, start: sm.index, end: secRe.lastIndex });
    }

    const sections = [];
    for (let i = 0; i < markers.length; i++) {
      const endPos = i + 1 < markers.length ? markers[i + 1].start : html.length;
      let chunk = html.slice(markers[i].end, endPos).replace(/<font[^>]*size\s*=\s*["']?2["']?[^>]*>[\s\S]*$/i, '');
      const text = cleanTextLines(stripHtmlToText(chunk)).replace(/^\u25ba\s*/gm, '• ');
      if (text && text.length > 5) {
        sections.push({ heading: markers[i].heading, content: text });
      }
    }
    if (sections.length > 0 && !chaptersByRemId.has(rem.id)) {
      chaptersByRemId.set(rem.id, {
        remedyId: rem.id,
        heading: title,
        sections,
      });
    }
  }
  return [...chaptersByRemId.values()];
}

// ============================================================================
// 3. C.M. Boger - Synoptic Key Materia Medica + Relations
// ============================================================================
function parseBogerMateriaMedica() {
  const dir = path.join(PD_ROOT, 'italics-html/bogersyn');
  const mmFiles = fs.readdirSync(dir).filter((f) => /^mm.*\.htm$/i.test(f)).sort();
  const chaptersByRemId = new Map();

  for (const f of mmFiles) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8');
    // Split at each remedy header: <font size="4" color="#800000"><p align="CENTER">NAME</p>
    const remHeaderRe = /<font[^>]*size\s*=\s*["']?4["']?[^>]*color\s*=\s*["']?#800000["']?[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
    const matches = [];
    let m;
    while ((m = remHeaderRe.exec(html)) !== null) {
      const title = cleanTextLines(stripHtmlToText(m[1]));
      if (title) matches.push({ title, start: m.index, end: remHeaderRe.lastIndex });
    }

    for (let i = 0; i < matches.length; i++) {
      const { title, end } = matches[i];
      const nextStart = i + 1 < matches.length ? matches[i + 1].start : html.length;
      const chunkHtml = html.slice(end, nextStart);
      const rem = resolveFromHeadingAndFilename(title);
      if (!rem) continue;

      const fullText = cleanTextLines(stripHtmlToText(chunkHtml))
        .replace(/Copyright.*$/gim, '')
        .trim();
      if (!fullText) continue;

      // Split REGION:, WORSE:, BETTER:, Clinical Keynotes, Related:
      const sections = [];
      const regionM = fullText.match(/REGION:\s*([\s\S]*?)(?=\n(?:WORSE|BETTER):|$)/i);
      const worseM = fullText.match(/WORSE:\s*([\s\S]*?)(?=\nBETTER:|$)/i);
      const betterM = fullText.match(/BETTER:\s*([\s\S]*?)(?=\n[A-Z][^:\n]{10,}|$)/i);

      if (regionM) sections.push({ heading: 'Region / Sphere', content: regionM[1].trim() });
      if (worseM) sections.push({ heading: 'Worse (Aggravations)', content: worseM[1].trim() });
      if (betterM) sections.push({ heading: 'Better (Ameliorations)', content: betterM[1].trim() });

      // Extract remaining clinical paragraph after BETTER section
      let bodyText = fullText;
      if (betterM) {
        const idx = fullText.indexOf(betterM[0]);
        bodyText = fullText.slice(idx + betterM[0].length).trim();
      } else if (worseM) {
        const idx = fullText.indexOf(worseM[0]);
        bodyText = fullText.slice(idx + worseM[0].length).trim();
      }
      if (bodyText) {
        sections.push({ heading: 'Synoptic Keynotes & Generals', content: bodyText });
      }
      if (sections.length > 0 && !chaptersByRemId.has(rem.id)) {
        chaptersByRemId.set(rem.id, {
          remedyId: rem.id,
          heading: title,
          sections,
        });
      }
    }
  }
  return [...chaptersByRemId.values()];
}

// ============================================================================
// 4. Samuel Hahnemann - Chronic Diseases (HTML) + Materia Medica Pura (TXT)
// ============================================================================
function parseHahnemannCombined() {
  const byRemId = new Map();

  function addSections(rem, headingTitle, newSections) {
    if (!rem || newSections.length === 0) return;
    const prev = byRemId.get(rem.id) || {
      remedyId: rem.id,
      heading: headingTitle || rem.name,
      sections: [],
    };
    prev.sections.push(...newSections);
    byRemId.set(rem.id, prev);
  }

  // 4A. Chronic Diseases (HTML)
  const cdDir = path.join(PD_ROOT, 'html/hahchrdi');
  const cdFiles = fs
    .readdirSync(cdDir)
    .filter((f) => /\.htm$/i.test(f) && !/^(index|indexfirstpart|prefaces|hahchr00|fr.*)\.htm$/i.test(f))
    .sort();

  for (const f of cdFiles) {
    const html = fs.readFileSync(path.join(cdDir, f), 'utf8');
    const titleM = html.match(/<font[^>]*size\s*=\s*["']?5["']?[^>]*color\s*=\s*["']?#ff0000["']?[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i)
      || html.match(/<title>([^.-]+)/i);
    const rawTitle = titleM ? cleanTextLines(stripHtmlToText(titleM[1])).split('\n')[0].replace(/\.$/, '').trim() : f.replace(/\.htm$/i, '');
    const rem = resolveFromHeadingAndFilename(rawTitle, f);
    if (!rem) continue;

    // Strip header banner before red title
    const bodyIdx = titleM ? titleM.index + titleM[0].length : 0;
    const cleanBody = cleanTextLines(stripHtmlToText(html.slice(bodyIdx)))
      .replace(/^Presented by.*$/gim, '')
      .replace(/Copyright.*$/gim, '')
      .trim();
    if (!cleanBody || cleanBody.length < 80) continue;

    // Split huge Hahnemann provings into Intro + Pathogenesis blocks (~6k chars per section for fast UI rendering & search)
    const parts = [];
    const chunkSize = 6000;
    for (let offset = 0, partIdx = 1; offset < cleanBody.length && partIdx <= 8; offset += chunkSize, partIdx++) {
      let end = Math.min(cleanBody.length, offset + chunkSize);
      if (end < cleanBody.length) {
        const nl = cleanBody.indexOf('\n', end);
        if (nl !== -1 && nl - end < 600) end = nl;
      }
      const chunk = cleanBody.slice(offset, end).trim();
      if (chunk) {
        parts.push({
          heading: partIdx === 1 ? 'Chronic Diseases — Preface & Pathogenesis' : `Chronic Diseases — Symptoms (Part ${partIdx})`,
          content: chunk,
        });
      }
    }
    addSections(rem, rawTitle, parts);
  }

  // 4B. Materia Medica Pura Vols 1 & 2 (Archive.org TXT)
  const mmpFiles = [
    path.join(PD_ROOT, 'txt/hahnemann_mmp_vol2.txt'), // Vol I: Aconitum - Ipecacuanha
    path.join(PD_ROOT, 'txt/hahnemann_mmp_vol1.txt'), // Vol II: Ledum - Verbascum
  ];
  const mmpRemRegex = /^(ACONITUM(?:\s+NAPELLUS)?|AMBRA\s+GRISEA|ANGUSTURA|ARGENTUM|ARNICA|ARSENICUM|ASARUM|AURUM|BELLADONNA|BISMUTHUM|BRYONIA|CALCAREA\s+ACETICA|CAMPHORA|CANNABIS|CAPSICUM|CARBO\s+ANIMALIS|CARBO\s+VEGETABILIS|CHAMOMILLA|CHELIDONIUM|CHINA|CICUTA|CINA|COCCULUS|COLOCYNTHIS|CONIUM|CYCLAMEN|DIGITALIS|DROSERA|DULCAMARA|EUPHRASIA|FERRUM|GUAIACUM|HELLEBORUS\s+NIGER|HEPAR\s+SULPHURIS\s+CALCAREUM|HYOSCYAMUS|IGNATIA|IPECACUANHA|LEDUM|MAGNES|MANGANUM\s+ACETICUM|MENYANTHES\s+TRIFOLIATA|MERCURIUS|MOSCHUS|MURIATICUM\s+ACIDUM|NUX\s+VOMICA|OLEANDER|OPIUM|PHOSPHORICUM\s+ACIDUM|PULSATILLA|RHEUM|RHUS|RUTA|SAMBUCUS|SARSAPARILLA|SCILLA|SPIGELIA|SPONGIA|STANNUM|STAPHISAGRIA|STRAMONIUM|SULPHUR|TARAXACUM|THUJA|VERATRUM|VERBASCUM)[.,]?\s*1\b/i;

  for (const file of mmpFiles) {
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, 'utf8');
    const lines = raw.split('\n');
    const boundaries = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim().replace(/\s+/g, ' ');
      const m = l.match(mmpRemRegex);
      if (m && i > 500) {
        boundaries.push({ name: m[1], line: i });
      }
    }

    for (let b = 0; b < boundaries.length; b++) {
      const start = boundaries[b].line;
      const end = b + 1 < boundaries.length ? boundaries[b + 1].line : lines.length;
      const title = boundaries[b].name;
      const rem = resolveFromHeadingAndFilename(title);
      if (!rem) continue;

      // Normalize whitespace from Archive.org double-spaced OCR
      const rawBlock = lines
        .slice(start, end)
        .join('\n')
        .replace(/  +/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (rawBlock.length < 150) continue;

      const sections = [];
      const chunkSize = 6000;
      for (let off = 0, partIdx = 1; off < rawBlock.length && partIdx <= 6; off += chunkSize, partIdx++) {
        let sliceEnd = Math.min(rawBlock.length, off + chunkSize);
        if (sliceEnd < rawBlock.length) {
          const nl = rawBlock.indexOf('\n', sliceEnd);
          if (nl !== -1 && nl - sliceEnd < 600) sliceEnd = nl;
        }
        sections.push({
          heading: partIdx === 1 ? 'Materia Medica Pura — Proving & Schema' : `Materia Medica Pura — Symptoms (Part ${partIdx})`,
          content: rawBlock.slice(off, sliceEnd).trim(),
        });
      }
      addSections(rem, rem.name, sections);
    }
  }

  return [...byRemId.values()];
}

// ============================================================================
// 5. E.A. Farrington - Clinical Materia Medica (Archive.org TXT)
// ============================================================================
function parseFarringtonCmm() {
  const file = path.join(PD_ROOT, 'txt/farrington_cmm.txt');
  if (!fs.existsSync(file)) return [];
  const raw = fs.readFileSync(file, 'utf8');
  const indexCut = raw.lastIndexOf('INDEX.');
  const body = (indexCut > raw.length * 0.8 ? raw.slice(0, indexCut) : raw).replace(/\r/g, '');
  const lines = body.split('\n');

  const lecRe = /^LECTURE\s+([IVXLC]+)\.?$/;
  const lectures = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim().replace(/\s+/g, ' ');
    const m = l.match(lecRe);
    if (m) {
      let title = '';
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        const cand = lines[j].trim().replace(/\s+/g, ' ');
        if (cand && cand.length > 2) {
          title = cand;
          break;
        }
      }
      lectures.push({ num: m[1], title, line: i });
    }
  }

  const byRemId = new Map();
  for (let i = 0; i < lectures.length; i++) {
    const { num, title, line } = lectures[i];
    const nextLine = i + 1 < lectures.length ? lectures[i + 1].line : lines.length;
    const text = lines
      .slice(line, nextLine)
      .join('\n')
      .replace(/  +/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (text.length < 200) continue;

    // Clean common Archive.org OCR artifacts in lecture titles (e.g., RANUNCULACE^ -> RANUNCULACEAE)
    const cleanTitle = title
      .replace(/\.$/, '')
      .replace(/\s*\(continued\).*/i, '')
      .replace(/([A-Z]{3,})CE[\^i]/g, '$1CEAE')
      .replace(/\s+/g, ' ')
      .trim();
    const candidates = cleanTitle
      .split(/\s+(?:AND|,|&)\s+/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);

    const matchedRemedies = new Map();
    for (const c of candidates) {
      const rem = resolveFromHeadingAndFilename(c);
      if (rem) matchedRemedies.set(rem.id, rem);
    }

    // Also scan first 25 lines of lecture for lead remedies taught in group/family lectures
    if (matchedRemedies.size === 0) {
      const headChunk = text.slice(0, 3500);
      for (const wordM of headChunk.matchAll(/\b([A-Z][a-z]{3,16}(?:\s+[a-z]{3,14})?)\b/g)) {
        const rem = resolver.resolve(wordM[1]);
        if (rem && matchedRemedies.size < 12) matchedRemedies.set(rem.id, rem);
      }
    }

    for (const rem of matchedRemedies.values()) {
      const prev = byRemId.get(rem.id) || {
        remedyId: rem.id,
        heading: rem.name,
        sections: [],
      };
      // Chunk lecture text cleanly
      const chunkSize = 6500;
      for (let off = 0, p = 1; off < text.length && p <= 5; off += chunkSize, p++) {
        let sliceEnd = Math.min(text.length, off + chunkSize);
        if (sliceEnd < text.length) {
          const nl = text.indexOf('\n', sliceEnd);
          if (nl !== -1 && nl - sliceEnd < 600) sliceEnd = nl;
        }
        prev.sections.push({
          heading:
            p === 1
              ? `Lecture ${num}: ${cleanTitle}`
              : `Lecture ${num}: ${cleanTitle} (Part ${p})`,
          content: text.slice(off, sliceEnd).trim(),
        });
      }
      byRemId.set(rem.id, prev);
    }
  }
  return [...byRemId.values()];
}

// ============================================================================
// 6. J.H. Clarke - The Prescriber -> philosophy-corpus.json.gz ("clarke-prescriber")
// ============================================================================
function parseClarkePrescriber() {
  const dir = path.join(PD_ROOT, 'html/clarkeprescriber');
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^[a-z]\.htm$/i.test(f))
    .sort();
  const entries = [];
  const seenIds = new Set();

  for (const f of files) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8');
    const condRe = /<a\s+name\s*=\s*["']([^"']+)["'][^>]*><\/a>(?:&nbsp;|\s|<\/p>)*[\s\S]{0,80}?<p[^>]*>([\s\S]*?)<\/p>/gi;
    const markers = [];
    let m;
    while ((m = condRe.exec(html)) !== null) {
      const anchor = m[1].trim();
      const condName = cleanTextLines(stripHtmlToText(m[2])).replace(/[.:\s]+$/, '').trim();
      if (condName && anchor && !/^(top)$/i.test(anchor)) {
        markers.push({ anchor, condName, start: m.index, end: condRe.lastIndex });
      }
    }

    for (let i = 0; i < markers.length; i++) {
      const nextStart = i + 1 < markers.length ? markers[i + 1].start : html.length;
      const bodyHtml = html.slice(markers[i].end, nextStart);
      const cleanBody = cleanTextLines(stripHtmlToText(bodyHtml))
        .replace(/\[\s*top\s*\]/gi, '')
        .replace(/Copyright.*$/gim, '')
        .trim();
      if (!cleanBody || cleanBody.length < 25) continue;

      const id = `prescriber-${f[0]}-${markers[i].anchor.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      entries.push({
        id,
        book: 'clarke-prescriber',
        title: `Clarke's Prescriber • ${markers[i].condName}`,
        content: cleanBody,
      });
    }
  }
  return entries;
}

// ============================================================================
// 7. Merge Boger Complementary / Antagonistic pairs into remedy-relations.json.gz
// ============================================================================
function mergeBogerRelations() {
  const relRaw = JSON.parse(zlib.gunzipSync(fs.readFileSync(REL_GZ)).toString('utf8'));
  const entries = relRaw.entries || {};

  function ensureEntry(remId) {
    const k = String(remId);
    if (!entries[k]) {
      entries[k] = { complementary: [], antidotes: [], inimical: [], followsWell: [], compare: [] };
    }
    return entries[k];
  }
  function pushUnique(arr, id) {
    if (id && !arr.includes(id)) arr.push(id);
  }

  // Boger complement.htm & antagon.htm
  for (const [fname, field] of [
    ['complement.htm', 'complementary'],
    ['antagon.htm', 'inimical'],
  ]) {
    const fpath = path.join(PD_ROOT, 'italics-html/bogersyn', fname);
    if (!fs.existsSync(fpath)) continue;
    const html = fs.readFileSync(fpath, 'utf8');
    const rows = [...html.matchAll(/<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi)];
    for (const r of rows) {
      const left = cleanTextLines(stripHtmlToText(r[1]));
      const right = cleanTextLines(stripHtmlToText(r[2]));
      const remA = resolver.resolve(left);
      if (!remA) continue;
      for (const tok of right.split(/[,;.]+/)) {
        const remB = resolver.resolve(tok.trim());
        if (remB && remB.id !== remA.id) {
          pushUnique(ensureEntry(remA.id)[field], remB.id);
        }
      }
    }
  }

  relRaw.entries = entries;
  fs.writeFileSync(REL_GZ, zlib.gzipSync(JSON.stringify(relRaw), { level: 6 }));
  return Object.keys(entries).length;
}

// ============================================================================
// Execute All Parsers
// ============================================================================
console.log('Parsing classical public-domain Materia Medica books...');
const clarke = parseClarkeDictionary();
const hering = parseHeringCondensed();
const boger = parseBogerMateriaMedica();
const hahnemann = parseHahnemannCombined();
const farrington = parseFarringtonCmm();

const classicalPayload = {
  sources: {
    hahnemann: 'Samuel Hahnemann — Materia Medica Pura (Vols I–II) & The Chronic Diseases',
    boger: 'Cyrus Maxwell Boger — A Synoptic Key of the Materia Medica',
    clarke: 'John Henry Clarke — A Dictionary of Practical Materia Medica',
    hering: 'Constantine Hering — Condensed Materia Medica',
    farrington: 'Ernest Albert Farrington — A Clinical Materia Medica',
  },
  hahnemann,
  boger,
  clarke,
  hering,
  farrington,
};

fs.mkdirSync(path.dirname(OUT_MM_JSON), { recursive: true });
fs.writeFileSync(OUT_MM_JSON, JSON.stringify(classicalPayload), 'utf8');
fs.writeFileSync(OUT_MM_GZ, zlib.gzipSync(JSON.stringify(classicalPayload), { level: 6 }));

console.log(`classical-mm counts -> Hahnemann:${hahnemann.length}, Boger:${boger.length}, Clarke:${clarke.length}, Hering:${hering.length}, Farrington:${farrington.length}`);
console.log(`Sizes -> JSON=${(fs.statSync(OUT_MM_JSON).size / 1024 / 1024).toFixed(2)} MB, GZ=${(fs.statSync(OUT_MM_GZ).size / 1024 / 1024).toFixed(2)} MB`);

// Merge Clarke's Prescriber cleanly into philosophy-corpus.json.gz (deduplicated)
const philRaw = JSON.parse(zlib.gunzipSync(fs.readFileSync(PHIL_GZ)).toString('utf8'));
const existingPhil = (philRaw.entries || []).filter((e) => e.book !== 'clarke-prescriber');
const prescriberEntries = parseClarkePrescriber();
philRaw.entries = [...existingPhil, ...prescriberEntries];
fs.writeFileSync(PHIL_GZ, zlib.gzipSync(JSON.stringify(philRaw), { level: 6 }));
console.log(`philosophy-corpus.json.gz -> ${philRaw.entries.length} entries (added ${prescriberEntries.length} Clarke Prescriber guides)`);

const relCount = mergeBogerRelations();
console.log(`remedy-relations.json.gz -> ${relCount} total remedies with relations`);
