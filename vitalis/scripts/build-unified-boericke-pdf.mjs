import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';

const WORK_DIR = process.cwd();
const MM_GZ = path.join(WORK_DIR, 'vitalis/data/runtime/boericke-mm.json.gz');
const ORIG_PDF = path.join(WORK_DIR, 'reference-books/boericke-materia-medica-repertory.original.pdf');
const CELTIC_PDF = path.join(WORK_DIR, 'reference-books/Boericke_Materia_Medica.celtic-boar.pdf');
const OUT_PDF = path.join(WORK_DIR, 'public/books/boericke-materia-medica-repertory.pdf');

const pdfjsPath = path.join(WORK_DIR, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs');
const pdfjs = await import(pathToFileURL(pdfjsPath).href);

async function extractPdfPages(filePath, startPage = 1, endPage = Infinity) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, disableFontFace: true, verbosity: 0 }).promise;
  const maxP = Math.min(doc.numPages, endPage);
  const pages = [];
  for (let i = startPage; i <= maxP; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let lastY = null;
    const parts = [];
    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
        parts.push('\n');
      } else if (parts.length > 0 && parts[parts.length - 1] !== '\n' && !parts[parts.length - 1].endsWith(' ') && !item.str.startsWith(' ')) {
        parts.push(' ');
      }
      parts.push(item.str);
      lastY = y;
    }
    pages.push({ page: i, text: parts.join('').replace(/[ \t]+\n/g, '\n').trim() });
  }
  return pages;
}

function normalizeWinAnsi(str) {
  return String(str || '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .replace(/[–—]/g, '--')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/°/g, ' deg ')
    .replace(/\u00a0/g, ' ')
    // Fix dropped oe/ae artifacts from original pdf-lib extraction
    .replace(/\bhom opath/gi, (m) => (m[0] === 'H' ? 'Homoeopath' : 'homoeopath'))
    .replace(/\b([A-Za-z]{2,}[hH])\s+(a|A)\b/g, (full, p1) => {
      // Only fix true medical stems ending in -rrh / -RRH (diarrh a, leucorrh a, DIARRH A, etc.)
      if (/rrh$/i.test(p1)) return p1 + (p1 === p1.toUpperCase() ? 'OEA' : 'oea');
      return full;
    })
    .replace(/\b([Gg]onorrh)\s+(al)\b/g, (_, p1, p2) => p1 + 'oeal')
    .replace(/\b([Dd]yspn|DYSPN)\s+(a|A)\b/g, (_, p1) => p1 + (p1 === p1.toUpperCase() ? 'OEA' : 'oea'))
    .replace(/\bdema\b/g, 'oedema')
    .replace(/\bDEMA\b/g, 'OEDEMA')
    .replace(/\bnanthe\b/g, 'Oenanthe')
    .replace(/\bAEnanthe\b/g, 'Oenanthe')
    .replace(/\bstrus\b/g, 'Oestrus')
    .replace(/\b([Aa]n)\s+(mia)\b/g, '$1ae$2')
    .replace(/\b(Satyriasis|RIGG)\s+(S)\s+(DlSEASE|DISEASE)\b/g, "RIGG'S DISEASE")
    .replace(/RIGG S DlSEASE/g, "RIGG'S DISEASE")
    // Known typos from original source
    .replace(/>From\b/g, 'From')
    .replace(/\bAmbergis\b/g, 'Ambergris')
    .replace(/\bAndalasite\b/g, 'Andalusite')
    .replace(/\bPictrate\b/g, 'Picrate')
    .replace(/\bCloride of Potassium\b/g, 'Chloride of Potassium')
    .replace(/\bLOLEUM TEMULENTUM\b/g, 'LOLIUM TEMULENTUM')
    .replace(/\bXANTOXYLUM FRAXINEUM\b/g, 'XANTHOXYLUM FRAXINEUM')
    .replace(/\bXANTOXYLUM\b/g, 'XANTHOXYLUM')
    .replace(/\bOttawa,\s*I11\b/g, 'Ottawa, Ill.')
    .replace(/\bK clo\.\s*3\b/g, 'KClO3')
    .replace(/\bhperchlorhydria\b/g, 'hyperchlorhydria')
    .replace(/\bThe does is important\b/g, 'The dose is important')
    .replace(/\bFrequent desire tu urinate\b/g, 'Frequent desire to urinate')
    .replace(/\bChrysanhemum\b/g, 'Chrysanthemum')
    .replace(/\bVirburnum\b/g, 'Viburnum')
    .replace(/\bSalycyl\b/g, 'Salicyl')
    .replace(/\bVioia tric\b/g, 'Viola tric')
    .replace(/\bRigitidy\b/g, 'Rigidity')
    .replace(/\bperenchymatous\b/g, 'parenchymatous')
    .replace(/\bparenchrymatous\b/g, 'parenchymatous')
    .replace(/\bother-omatous\b/g, 'atheromatous')
    .replace(/\btoo foot\b/g, 'to foot')
    // Strip remaining non-WinAnsi chars cleanly just in case
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ');
}

// 1. Extract Preface to Ninth Edition from Celtic Boar PDF (pp. 4-5)
console.log('Extracting Preface from Celtic Boar PDF...');
const prefacePages = await extractPdfPages(CELTIC_PDF, 4, 5);
const prefaceParagraphs = [];
for (const p of prefacePages) {
  const lines = p.text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && l !== 'William Boericke Homoeopathic Materia Medica' && !/^\d+$/.test(l));
  for (const l of lines) {
    if (l === 'PREFACE TO THE NINTH EDITION' || l === 'William Boericke' || l === '1849-1929, US') continue;
    prefaceParagraphs.push(normalizeWinAnsi(l));
  }
}
// Reconstruct coherent paragraphs (join wrapped lines cleanly)
const joinedPreface = [];
let curPara = '';
for (const line of prefaceParagraphs) {
  if (!curPara) {
    curPara = line;
  } else if (curPara.endsWith('-')) {
    curPara = curPara.slice(0, -1) + line;
  } else if (/^(WILLIAM BOERICKE, M\.D\.|San Francisco, June, 1927\.)$/.test(line)) {
    if (curPara) joinedPreface.push(curPara);
    joinedPreface.push(line);
    curPara = '';
  } else if (/^[A-Z"]/.test(line) && /[.!?"]$/.test(curPara) && curPara.length > 180) {
    joinedPreface.push(curPara);
    curPara = line;
  } else {
    curPara += ' ' + line;
  }
}
if (curPara) joinedPreface.push(curPara);

// 2. Extract and stitch Oscar E. Boericke Repertory from Original PDF (pp. 440-760)
console.log('Extracting & stitching Part II Repertory from original workspace PDF (pp. 440-760)...');
const repPages = await extractPdfPages(ORIG_PDF, 440, 760);
const repRawLines = [];
for (const p of repPages) {
  let lines = p.text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const l of lines) {
    if (l === "Boericke's New Manual of Homoeopathic Materia Medica & Repertory") continue;
    if (/^Page \d+$/.test(l)) continue;
    if (l.startsWith('PART II - CLINICAL REPERTORY')) continue;
    repRawLines.push(l);
  }
}

// Segment into HTML sub-blocks by markers ('REPERTORY' / 'by Oscar E. BOERICKE, M.D.')
const blocks = [];
let curBlock = null;
for (let i = 0; i < repRawLines.length; i++) {
  const l = repRawLines[i];
  if (l === 'main' || l === 'Next >>>>>') continue;
  if (l === 'REPERTORY' && repRawLines[i + 1] && repRawLines[i + 1].includes('Oscar E. BOERICKE')) {
    if (curBlock && curBlock.lines.length > 0) blocks.push(curBlock);
    i += 1; // skip "by Oscar E. BOERICKE, M.D."
    const nextHeading = repRawLines[i + 1] || 'UNKNOWN';
    curBlock = { heading: nextHeading, lines: [] };
    continue;
  }
  if (curBlock) curBlock.lines.push(normalizeWinAnsi(l));
}
if (curBlock && curBlock.lines.length > 0) blocks.push(curBlock);

console.log(`Parsed ${blocks.length} Repertory blocks:`);
blocks.forEach((b, idx) => console.log(`  [${idx}] ${b.heading} (${b.lines.length} lines)`));

// Merge continuation blocks ([24..29] -> back into their parent chapters!)
const prefatoryBlock = blocks.find((b) => b.heading === 'PREFATORY NOTE TO THE REPERTORY');
const chapterOrder = [];
const chapterMap = new Map();
for (const b of blocks) {
  if (b.heading === 'PREFATORY NOTE TO THE REPERTORY') continue;
  if (!chapterMap.has(b.heading)) {
    chapterMap.set(b.heading, []);
    chapterOrder.push(b.heading);
  }
  // If continuation block, skip repeated chapter title line (first line)
  const linesToAppend = chapterMap.get(b.heading).length > 0 ? b.lines.slice(1) : b.lines;
  chapterMap.get(b.heading).push(...linesToAppend);
}
console.log(`Merged into ${chapterOrder.length} continuous chapters:`, chapterOrder.join(', '));

// Reconstruct lines into rubric entries (unwrap hyphenated/wrapped continuation lines cleanly)
function parseRepertoryEntries(lines) {
  const entries = [];
  let buf = '';
  const flush = () => {
    if (buf.trim()) entries.push(buf.trim());
    buf = '';
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    // Detect structural headers or new rubric lines
    const isAllCaps = /^[A-Z][A-Z0-9\s,\-\(\)\*&\/\.'\[\]]{2,}$/.test(line) && !line.includes('--');
    const startsRubric = line.includes(' -- ');
    if (isAllCaps) {
      flush();
      entries.push({ type: 'heading', text: line });
    } else if (!buf) {
      buf = line;
    } else if (/[A-Za-z]\-$/.test(buf)) {
      // hyphenated word wrap across line
      buf = buf.slice(0, -1) + line;
    } else if (/[\.,\)]$/.test(buf) && (/^[A-Z]/.test(line) || startsRubric)) {
      flush();
      buf = line;
    } else if (/--$/.test(buf)) {
      // line broke right after "--"
      buf = buf + ' ' + line;
    } else if (startsRubric && /[\.\)]$/.test(buf)) {
      flush();
      buf = line;
    } else {
      buf = buf + ' ' + line;
    }
  }
  flush();
  return entries.map((e) => (typeof e === 'string' ? { type: 'rubric', text: e } : e));
}

// 3. Load fixed Boericke MM JSON
const mm = JSON.parse(zlib.gunzipSync(fs.readFileSync(MM_GZ)).toString('utf8'));
console.log(`Loaded ${mm.chapters.length} unique Boericke MM chapters.`);

// 4. Build unified PDF with pdf-lib
console.log('Rendering unified PDF...');
const pdfDoc = await PDFDocument.create();
pdfDoc.setTitle("Boericke's New Manual of Homoeopathic Materia Medica & Repertory (Unified 9th Edition)");
pdfDoc.setAuthor('William Boericke, M.D. & Oscar E. Boericke, M.D.');
pdfDoc.setSubject('Homoeopathic Materia Medica & Clinical Repertory (Unified & Verified)');
pdfDoc.setProducer('Dr. Sheetal Clinic Library Builder (pdf-lib)');
pdfDoc.setCreationDate(new Date());

const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN_X = 48;
const TOP_Y = PAGE_H - 54;
const BOTTOM_Y = 46;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const COL_INK = rgb(0.08, 0.13, 0.11);
const COL_MUTED = rgb(0.36, 0.42, 0.39);
const COL_GOLD = rgb(0.62, 0.48, 0.2);
const COL_TEAL = rgb(0.05, 0.42, 0.41);
const COL_LINE = rgb(0.84, 0.81, 0.75);

let curPage = null;
let curY = TOP_Y;
let pageNumber = 0;
let runningSubHeader = '';
const bookmarkTargets = []; // { title, level, pageIdx, y }

function addBookmark(title, level, pageIdx = pdfDoc.getPageCount() - 1, y = curY) {
  bookmarkTargets.push({ title, level, pageIdx, y });
}

function newPage(subHeader = runningSubHeader, skipChrome = false) {
  curPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  pageNumber = pdfDoc.getPageCount();
  runningSubHeader = subHeader;
  if (!skipChrome) {
    curPage.drawText("Boericke's New Manual of Homoeopathic Materia Medica & Repertory", {
      x: MARGIN_X,
      y: PAGE_H - 28,
      size: 7.5,
      font: fontItalic,
      color: COL_MUTED,
    });
    if (subHeader) {
      const sw = fontBold.widthOfTextAtSize(subHeader, 7.5);
      curPage.drawText(subHeader, {
        x: PAGE_W - MARGIN_X - sw,
        y: PAGE_H - 28,
        size: 7.5,
        font: fontBold,
        color: COL_GOLD,
      });
    }
    curPage.drawLine({
      start: { x: MARGIN_X, y: PAGE_H - 34 },
      end: { x: PAGE_W - MARGIN_X, y: PAGE_H - 34 },
      thickness: 0.5,
      color: COL_LINE,
    });
    const pgLabel = `Page ${pageNumber}`;
    const pw = fontRegular.widthOfTextAtSize(pgLabel, 8);
    curPage.drawText(pgLabel, {
      x: (PAGE_W - pw) / 2,
      y: 24,
      size: 8,
      font: fontRegular,
      color: COL_MUTED,
    });
  }
  curY = TOP_Y;
  return curPage;
}

function ensureSpace(neededHeight, subHeader = runningSubHeader) {
  if (!curPage || curY - neededHeight < BOTTOM_Y) {
    newPage(subHeader);
    return true;
  }
  return false;
}

// Parse inline *italic* spans and wrap lines neatly
function parseRichRuns(text, baseFont, italicFont) {
  const runs = [];
  const parts = text.split(/(\*[^*]+\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      runs.push({ text: part.slice(1, -1), font: italicFont });
    } else {
      runs.push({ text: part.replace(/\*\*/g, ''), font: baseFont });
    }
  }
  return runs;
}

function wrapRuns(runs, maxWidth, fontSize) {
  const tokens = [];
  for (const r of runs) {
    const words = r.text.split(/(\s+)/);
    for (const w of words) {
      if (w) tokens.push({ text: w, font: r.font });
    }
  }
  const lines = [];
  let line = [];
  let lineW = 0;
  for (const tok of tokens) {
    const w = tok.font.widthOfTextAtSize(tok.text, fontSize);
    if (/^\s+$/.test(tok.text)) {
      if (line.length > 0) {
        line.push(tok);
        lineW += w;
      }
      continue;
    }
    if (line.length > 0 && lineW + w > maxWidth) {
      // Trim trailing whitespace token
      while (line.length > 0 && /^\s+$/.test(line[line.length - 1].text)) line.pop();
      lines.push(line);
      line = [tok];
      lineW = w;
    } else {
      line.push(tok);
      lineW += w;
    }
  }
  if (line.length > 0) {
    while (line.length > 0 && /^\s+$/.test(line[line.length - 1].text)) line.pop();
    if (line.length > 0) lines.push(line);
  }
  return lines;
}

function drawRichParagraph(text, { fontSize = 9.5, lineHeight = 13, baseFont = fontRegular, italicFont = fontItalic, color = COL_INK, indent = 0, spaceAfter = 4, leadBoldPrefix = '' } = {}) {
  const runs = [];
  if (leadBoldPrefix) {
    runs.push({ text: leadBoldPrefix, font: fontBold });
  }
  runs.push(...parseRichRuns(text, baseFont, italicFont));
  const lines = wrapRuns(runs, CONTENT_W - indent, fontSize);
  for (const line of lines) {
    ensureSpace(lineHeight);
    // Coalesce adjacent tokens with the same font into single drawText calls to keep PDF compact & selectable
    const merged = [];
    for (const tok of line) {
      if (merged.length > 0 && merged[merged.length - 1].font === tok.font) {
        merged[merged.length - 1].text += tok.text;
      } else {
        merged.push({ text: tok.text, font: tok.font });
      }
    }
    let x = MARGIN_X + indent;
    for (const chunk of merged) {
      curPage.drawText(chunk.text, { x, y: curY, size: fontSize, font: chunk.font, color });
      x += chunk.font.widthOfTextAtSize(chunk.text, fontSize);
    }
    curY -= lineHeight;
  }
  curY -= spaceAfter;
}

// --- COVER PAGE (Page 1) ---
newPage('', true);
addBookmark('Cover', 0, 0, PAGE_H);
curPage.drawRectangle({ x: 24, y: 24, width: PAGE_W - 48, height: PAGE_H - 48, borderColor: COL_GOLD, borderWidth: 1.5 });
curPage.drawRectangle({ x: 30, y: 30, width: PAGE_W - 60, height: PAGE_H - 60, borderColor: COL_LINE, borderWidth: 0.6 });

const labelTop = "DR. SHEETAL'S CLINIC DIGITAL LIBRARY";
curPage.drawText(labelTop, {
  x: (PAGE_W - fontBold.widthOfTextAtSize(labelTop, 10)) / 2,
  y: PAGE_H - 120,
  size: 10,
  font: fontBold,
  color: COL_GOLD,
});
const title1 = "Boericke's New Manual of";
const title2 = 'Homoeopathic Materia Medica &';
const title3 = 'Clinical Repertory';
[title1, title2, title3].forEach((t, idx) => {
  curPage.drawText(t, {
    x: (PAGE_W - fontBold.widthOfTextAtSize(t, 24)) / 2,
    y: PAGE_H - 220 - idx * 32,
    size: 24,
    font: fontBold,
    color: COL_INK,
  });
});
const sub = 'Characteristic & Guiding Symptoms of All Remedies Paired with Clinical Repertory';
curPage.drawText(sub, {
  x: (PAGE_W - fontItalic.widthOfTextAtSize(sub, 11.5)) / 2,
  y: PAGE_H - 340,
  size: 11.5,
  font: fontItalic,
  color: COL_TEAL,
});
curPage.drawLine({ start: { x: 140, y: PAGE_H - 370 }, end: { x: PAGE_W - 140, y: PAGE_H - 370 }, thickness: 1, color: COL_GOLD });

const metaLines = [
  'Authors: William Boericke, M.D. & Oscar E. Boericke, M.D.',
  'Edition: 9th Edition (Unified, Deduplicated Study & Repertory Reference)',
  'Includes: 9th Edition Preface, 688 Deduplicated Remedies, Alphabetical Index,',
  'and Continuous Chapter-Aligned Clinical Repertory',
];
metaLines.forEach((m, idx) => {
  curPage.drawText(m, {
    x: (PAGE_W - fontRegular.widthOfTextAtSize(m, 10)) / 2,
    y: PAGE_H - 420 - idx * 20,
    size: 10,
    font: fontRegular,
    color: COL_MUTED,
  });
});

// --- PREFACE TO THE NINTH EDITION ---
newPage('Preface to the Ninth Edition');
addBookmark('Preface to the Ninth Edition', 0, pageNumber - 1, TOP_Y);
curPage.drawText('PREFACE TO THE NINTH EDITION', { x: MARGIN_X, y: curY, size: 15, font: fontBold, color: COL_TEAL });
curY -= 16;
curPage.drawText('William Boericke, M.D. (1849-1929)', { x: MARGIN_X, y: curY, size: 10, font: fontItalic, color: COL_GOLD });
curY -= 22;
for (const para of joinedPreface) {
  drawRichParagraph(para, { fontSize: 10, lineHeight: 14.5, spaceAfter: 8 });
}

// --- PART I: HOMOEOPATHIC MATERIA MEDICA ---
newPage('Part I -- Homoeopathic Materia Medica');
const part1StartPage = pageNumber;
addBookmark('Part I -- Homoeopathic Materia Medica', 0, pageNumber - 1, TOP_Y);
curPage.drawText('PART I -- HOMOEOPATHIC MATERIA MEDICA', { x: MARGIN_X, y: curY, size: 14, font: fontBold, color: COL_TEAL });
curY -= 22;

const remedyIndexEntries = [];
let curLetter = '';

for (const ch of mm.chapters) {
  ensureSpace(58, 'Part I -- Homoeopathic Materia Medica');
  const firstLetter = ch.heading[0]?.toUpperCase() || '';
  if (firstLetter !== curLetter && /[A-Z]/.test(firstLetter)) {
    curLetter = firstLetter;
    addBookmark(`MM Letter ${curLetter}`, 1, pageNumber - 1, curY);
  }
  remedyIndexEntries.push({ heading: ch.heading, page: pageNumber });

  curPage.drawLine({ start: { x: MARGIN_X, y: curY + 8 }, end: { x: PAGE_W - MARGIN_X, y: curY + 8 }, thickness: 0.4, color: COL_LINE });
  curPage.drawText(normalizeWinAnsi(ch.heading), { x: MARGIN_X, y: curY - 4, size: 11, font: fontBold, color: COL_TEAL });
  curY -= 19;

  for (let sIdx = 0; sIdx < ch.sections.length; sIdx++) {
    const sec = ch.sections[sIdx];
    const cleanContent = normalizeWinAnsi(sec.content);
    if (sIdx === 0 && sec.heading === ch.heading) {
      drawRichParagraph(cleanContent, { fontSize: 9.3, lineHeight: 12.6, spaceAfter: 4 });
    } else {
      const secHead = normalizeWinAnsi(sec.heading);
      drawRichParagraph(cleanContent, {
        fontSize: 9.3,
        lineHeight: 12.6,
        spaceAfter: 3.5,
        leadBoldPrefix: secHead ? `${secHead}.-- ` : '',
      });
    }
  }
  curY -= 6;
}

// --- ALPHABETICAL INDEX TO REMEDIES (2 Columns, pointing to exact PDF pages) ---
newPage('Alphabetical Index to Remedies');
const mmIndexStartPage = pageNumber;
addBookmark('Alphabetical Index to Remedies', 0, pageNumber - 1, TOP_Y);
curPage.drawText('ALPHABETICAL INDEX TO MATERIA MEDICA REMEDIES', { x: MARGIN_X, y: curY, size: 13, font: fontBold, color: COL_TEAL });
curY -= 16;
curPage.drawText(`All ${remedyIndexEntries.length} unique remedies (page numbers correspond to PDF pages)`, {
  x: MARGIN_X,
  y: curY,
  size: 8.5,
  font: fontItalic,
  color: COL_MUTED,
});
curY -= 18;

const sortedIndex = [...remedyIndexEntries].sort((a, b) => a.heading.localeCompare(b.heading));
const colGap = 20;
const colW = (CONTENT_W - colGap) / 2;
const rowH = 11.5;
let idxCursor = 0;
while (idxCursor < sortedIndex.length) {
  const rowsOnPage = Math.floor((curY - BOTTOM_Y) / rowH);
  if (rowsOnPage < 5) {
    newPage('Alphabetical Index to Remedies');
    continue;
  }
  const perPage = rowsOnPage * 2;
  const slice = sortedIndex.slice(idxCursor, idxCursor + perPage);
  const half = Math.ceil(slice.length / 2);
  for (let r = 0; r < half; r++) {
    const y = curY - r * rowH;
    const left = slice[r];
    if (left) {
      const pgStr = String(left.page);
      const maxTitleW = colW - fontBold.widthOfTextAtSize(pgStr, 8) - 8;
      let label = left.heading;
      while (fontRegular.widthOfTextAtSize(label, 7.8) > maxTitleW && label.length > 6) {
        label = label.slice(0, -4) + '...';
      }
      curPage.drawText(label, { x: MARGIN_X, y, size: 7.8, font: fontRegular, color: COL_INK });
      curPage.drawText(pgStr, { x: MARGIN_X + colW - fontBold.widthOfTextAtSize(pgStr, 8), y, size: 8, font: fontBold, color: COL_GOLD });
    }
    const right = slice[r + half];
    if (right) {
      const x0 = MARGIN_X + colW + colGap;
      const pgStr = String(right.page);
      const maxTitleW = colW - fontBold.widthOfTextAtSize(pgStr, 8) - 8;
      let label = right.heading;
      while (fontRegular.widthOfTextAtSize(label, 7.8) > maxTitleW && label.length > 6) {
        label = label.slice(0, -4) + '...';
      }
      curPage.drawText(label, { x: x0, y, size: 7.8, font: fontRegular, color: COL_INK });
      curPage.drawText(pgStr, { x: x0 + colW - fontBold.widthOfTextAtSize(pgStr, 8), y, size: 8, font: fontBold, color: COL_GOLD });
    }
  }
  idxCursor += slice.length;
  if (idxCursor < sortedIndex.length) {
    newPage('Alphabetical Index to Remedies');
  } else {
    curY -= half * rowH + 10;
  }
}

// --- PART II: CLINICAL REPERTORY (OSCAR E. BOERICKE, M.D.) ---
newPage('Part II -- Clinical Repertory (Prefatory Note)');
const part2StartPage = pageNumber;
addBookmark('Part II -- Clinical Repertory (Oscar E. Boericke, M.D.)', 0, pageNumber - 1, TOP_Y);
curPage.drawText('PART II -- CLINICAL REPERTORY', { x: MARGIN_X, y: curY, size: 14, font: fontBold, color: COL_TEAL });
curY -= 16;
curPage.drawText('by Oscar E. Boericke, M.D.', { x: MARGIN_X, y: curY, size: 10.5, font: fontItalic, color: COL_GOLD });
curY -= 22;

if (prefatoryBlock) {
  curPage.drawText('PREFATORY NOTE TO THE REPERTORY', { x: MARGIN_X, y: curY, size: 11, font: fontBold, color: COL_INK });
  curY -= 16;
  const prefLines = prefatoryBlock.lines.slice(1);
  // Join prefatory wrapped lines into paragraphs
  let pBuf = '';
  for (const pl of prefLines) {
    if (pl === 'Oscar Eugene Boericke M.D.') continue;
    if (/^(OSCAR E\. BOERICKE|Philadelphia, Pa\.)/.test(pl)) {
      if (pBuf) { drawRichParagraph(pBuf, { fontSize: 9.2, lineHeight: 12.5, spaceAfter: 6 }); pBuf = ''; }
      drawRichParagraph(pl, { fontSize: 9.2, lineHeight: 12.5, baseFont: fontBold, spaceAfter: 3 });
    } else if (/^(Firstly|Secondly|Thirdly|Fourth|Fifthly|A complete|Lastly)/.test(pl)) {
      if (pBuf) { drawRichParagraph(pBuf, { fontSize: 9.2, lineHeight: 12.5, spaceAfter: 6 }); pBuf = ''; }
      pBuf = pl;
    } else if (pBuf) {
      pBuf += ' ' + pl;
    } else {
      pBuf = pl;
    }
  }
  if (pBuf) drawRichParagraph(pBuf, { fontSize: 9.2, lineHeight: 12.5, spaceAfter: 8 });
}

const repChapterIndex = [];
for (const chapName of chapterOrder) {
  newPage(`Part II -- Repertory: ${chapName}`);
  repChapterIndex.push({ name: chapName, page: pageNumber });
  addBookmark(chapName, 1, pageNumber - 1, TOP_Y);

  curPage.drawText(chapName, { x: MARGIN_X, y: curY, size: 13, font: fontBold, color: COL_TEAL });
  curY -= 18;
  curPage.drawLine({ start: { x: MARGIN_X, y: curY + 8 }, end: { x: PAGE_W - MARGIN_X, y: curY + 8 }, thickness: 0.6, color: COL_GOLD });

  const entries = parseRepertoryEntries(chapterMap.get(chapName).slice(1));
  for (const entry of entries) {
    if (entry.type === 'heading') {
      ensureSpace(22);
      curY -= 2;
      curPage.drawText(entry.text, { x: MARGIN_X, y: curY, size: 9, font: fontBold, color: COL_GOLD });
      curY -= 12;
    } else {
      const idx = entry.text.indexOf(' -- ');
      if (idx !== -1) {
        const rubricPart = entry.text.slice(0, idx + 4);
        const remPart = entry.text.slice(idx + 4);
        drawRichParagraph(remPart, {
          fontSize: 8.4,
          lineHeight: 11.2,
          spaceAfter: 2.2,
          leadBoldPrefix: rubricPart,
        });
      } else {
        drawRichParagraph(entry.text, { fontSize: 8.4, lineHeight: 11.2, spaceAfter: 2.2 });
      }
    }
  }
}

// --- Add PDF Outlines / Bookmarks tree ---
function buildPdfOutlines(doc, items) {
  const ctx = doc.context;
  const rootDict = ctx.obj({ Type: PDFName.of('Outlines') });
  const rootRef = ctx.register(rootDict);

  // Group items: level 0 parents with level 1 children
  const topNodes = [];
  let curTop = null;
  for (const it of items) {
    if (it.level === 0) {
      curTop = { ...it, children: [] };
      topNodes.push(curTop);
    } else if (curTop) {
      curTop.children.push({ ...it, children: [] });
    }
  }

  function createChain(nodes, parentRef) {
    const refs = nodes.map((n) => {
      const pageRef = doc.getPage(n.pageIdx).ref;
      const destArr = ctx.obj([pageRef, PDFName.of('XYZ'), 0, n.y, null]);
      const dict = ctx.obj({
        Title: PDFString.of(n.title),
        Parent: parentRef,
        Dest: destArr,
      });
      return { node: n, dict, ref: ctx.register(dict) };
    });

    for (let i = 0; i < refs.length; i++) {
      if (i > 0) refs[i].dict.set(PDFName.of('Prev'), refs[i - 1].ref);
      if (i < refs.length - 1) refs[i].dict.set(PDFName.of('Next'), refs[i + 1].ref);
      if (refs[i].node.children.length > 0) {
        const childRes = createChain(refs[i].node.children, refs[i].ref);
        refs[i].dict.set(PDFName.of('First'), childRes.first);
        refs[i].dict.set(PDFName.of('Last'), childRes.last);
        refs[i].dict.set(PDFName.of('Count'), ctx.obj(-refs[i].node.children.length));
      }
    }
    return { first: refs[0].ref, last: refs[refs.length - 1].ref, count: refs.length };
  }

  const topRes = createChain(topNodes, rootRef);
  rootDict.set(PDFName.of('First'), topRes.first);
  rootDict.set(PDFName.of('Last'), topRes.last);
  rootDict.set(PDFName.of('Count'), ctx.obj(topNodes.length));
  doc.catalog.set(PDFName.of('Outlines'), rootRef);
}

buildPdfOutlines(pdfDoc, bookmarkTargets);

const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
fs.writeFileSync(OUT_PDF, pdfBytes);

const sizeMb = (pdfBytes.length / 1048576).toFixed(1);
console.log(`\nSaved unified PDF: ${OUT_PDF}`);
console.log(`  Total pages: ${pdfDoc.getPageCount()}`);
console.log(`  Size: ${pdfBytes.length} bytes (${sizeMb} MB)`);
console.log(`  Sections: Part I start=p.${part1StartPage}, Index start=p.${mmIndexStartPage}, Part II start=p.${part2StartPage}`);
console.log(`  Repertory chapter pages:`, repChapterIndex);
