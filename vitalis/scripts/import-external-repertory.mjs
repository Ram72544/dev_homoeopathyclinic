/**
 * Tier 2 & Tier 3 Repertory / Pharmacopoeia Importer for Vitalis
 *
 * Usage:
 *   node scripts/import-external-repertory.mjs --type=italics-html --dir=/tmp/vitalis-pd-sources/italics-html/boerirep [--dump-json=...]
 *   node scripts/import-external-repertory.mjs --type=boger-html --dir=/tmp/vitalis-pd-sources/italics-html/bogersyn [--dump-json=...] [--target=data/repertory/boger-rep.json.gz]
 *   node scripts/import-external-repertory.mjs --type=licensed-json --file=/path/to/licensed_rep.json --target=data/repertory/custom-rep.json.gz
 *   node scripts/import-external-repertory.mjs --type=hpus-csv --file=/path/to/hpus_monographs.csv
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { createRemedyResolver, decodeHtmlEntities, stripHtmlToText } from './lib/remedy-resolver.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.join('=')];
  })
);

if (!args.type) {
  console.log(`Vitalis Tier 2 & Tier 3 Data Importer
Supported modes:
  1) --type=italics-html --dir=<folder> [--dump-json=<out.json>]
     Recovers authentic Grade-2 (italicized) remedy entries from public-domain Boericke HTML (<i>...</i>) into data/repertory/boericke-rep.json.gz
  2) --type=boger-html --dir=<folder> [--dump-json=<out.json>] [--target=<out.json.gz>]
     Parses C.M. Boger's Synoptic Key HTML (3 clinical grades: bold-red=3, italic-blue=2, plain=1) into licensed-json & data/repertory/boger-rep.json.gz
  3) --type=licensed-json --file=<json> --target=<out.json.gz>
     Validates and ingests licensed/public-domain JSON with { source, chapters, remedies, rubrics, rr } supporting grades 1..4
  4) --type=hpus-csv --file=<csv>
     Merges official HPUS monograph status, Latin names, and taxonomy into data/repertory/remedy-taxonomy.json.gz`);
  process.exit(0);
}

const WORK_DIR = process.cwd();

/**
 * Linear FrontPage HTML token parser immune to unclosed <i>/<p>/<b> tag nesting.
 * Splits HTML into tag and text tokens while tracking active bold/italic/color state.
 */
function tokenizeFormattedSegments(fragmentHtml) {
  const tokens = [];
  const tagRe = /(<\/?[^>]+>)/g;
  let lastIdx = 0;
  let bold = 0;
  let italic = 0;
  const colorStack = [];

  function pushText(raw) {
    const txt = decodeHtmlEntities(raw).replace(/\s+/g, ' ');
    if (!txt) return;
    const color = colorStack.length ? colorStack[colorStack.length - 1] : '';
    tokens.push({
      text: txt,
      bold: bold > 0,
      italic: italic > 0,
      color: color.toLowerCase(),
    });
  }

  let m;
  while ((m = tagRe.exec(fragmentHtml)) !== null) {
    if (m.index > lastIdx) {
      pushText(fragmentHtml.slice(lastIdx, m.index));
    }
    const tag = m[1];
    lastIdx = tagRe.lastIndex;

    if (/^<(b|strong)(\s|>)/i.test(tag)) bold++;
    else if (/^<\/(b|strong)>/i.test(tag)) bold = Math.max(0, bold - 1);
    else if (/^<(i|em)(\s|>)/i.test(tag)) italic++;
    else if (/^<\/(i|em)>/i.test(tag)) italic = Math.max(0, italic - 1);
    else if (/^<font\b/i.test(tag)) {
      const cm = tag.match(/color\s*=\s*["']?([^"'\s>]+)/i);
      colorStack.push(cm ? cm[1] : '');
    } else if (/^<\/font>/i.test(tag)) {
      colorStack.pop();
    } else if (/^<\/(p|blockquote|div)>/i.test(tag)) {
      // FrontPage often closes </p> before </i> or </b>
      bold = 0;
      italic = 0;
    }
  }
  if (lastIdx < fragmentHtml.length) {
    pushText(fragmentHtml.slice(lastIdx));
  }
  return tokens;
}

function normalizeMatchText(s) {
  return decodeHtmlEntities(String(s || ''))
    .toLowerCase()
    .replace(/\(\s*see[^)]*\)/gi, ' ')
    .replace(/\u2014|--/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Resolve comma-separated remedy segments with known grade weights using canonical resolver.
 * Handles multi-word abbreviations separated by periods/commas (e.g., "Arg. n., Calc. c., Nux v.").
 */
function parseGradedRemedyRuns(runs, resolver, defaultGrade = 1) {
  const gradeByRemedyId = new Map();

  for (const run of runs) {
    let grade = defaultGrade;
    if (run.grade) {
      grade = run.grade;
    } else if (run.bold && (run.color.includes('ff0000') || run.color.includes('800000') || run.color === 'red')) {
      grade = 3;
    } else if (run.italic) {
      grade = 2;
    }

    // Split by comma or semicolon (and ignore trailing cross-refs in parentheses)
    const cleaned = run.text.replace(/\([^)]*\)/g, ' ');
    for (const part of cleaned.split(/[,;]+/)) {
      const candidate = part.replace(/^\s+|\s+$/g, '');
      if (!candidate || candidate.length < 2) continue;
      // Sometimes multiple dot-abbrevs appear separated by whitespace without comma inside parenthesized notes (rare)
      const direct = resolver.resolve(candidate);
      if (direct) {
        const prev = gradeByRemedyId.get(direct.id) || 0;
        if (grade > prev) gradeByRemedyId.set(direct.id, grade);
      } else {
        // Fallback: split on period+space only if it looks like concatenated abbrevs (e.g. "Chin. Led.")
        const dotChunks = candidate.split(/\.\s+(?=[A-Z])/);
        if (dotChunks.length > 1) {
          for (const dc of dotChunks) {
            const sub = resolver.resolve(dc + (dc.endsWith('.') ? '' : '.'));
            if (sub) {
              const prev = gradeByRemedyId.get(sub.id) || 0;
              if (grade > prev) gradeByRemedyId.set(sub.id, grade);
            }
          }
        }
      }
    }
  }
  return gradeByRemedyId;
}

export function validateAndWriteLicensedJson(raw, targetPath) {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid JSON root');
  if (!raw.source || !Array.isArray(raw.chapters) || !Array.isArray(raw.remedies) || !Array.isArray(raw.rubrics) || !raw.rr) {
    throw new Error('Expected JSON with { source, chapters, remedies, rubrics, rr } supporting grades 1..4');
  }

  const seenRubricIds = new Set();
  const seenPaths = new Set();
  const dedupRubrics = [];
  const cleanRr = {};
  let validLinks = 0;

  for (const tup of raw.rubrics) {
    if (!Array.isArray(tup) || tup.length < 7) {
      throw new Error(`Invalid rubric tuple: ${JSON.stringify(tup)}`);
    }
    const [id, motherId, isMother, chapterId, fullpath, leaf, childCount] = tup;
    const normPath = `${chapterId}::${String(fullpath).toLowerCase()}`;
    if (seenRubricIds.has(id) || seenPaths.has(normPath)) continue;
    seenRubricIds.add(id);
    seenPaths.add(normPath);
    dedupRubrics.push([id, motherId, isMother, chapterId, fullpath, leaf, childCount]);

    const arr = raw.rr[String(id)];
    if (Array.isArray(arr) && arr.length >= 2) {
      const bestGrade = new Map();
      for (let i = 0; i < arr.length; i += 2) {
        const remId = Number(arr[i]);
        const grade = Math.min(4, Math.max(1, Number(arr[i + 1]) || 1));
        if (!remId) continue;
        const prev = bestGrade.get(remId) || 0;
        if (grade > prev) bestGrade.set(remId, grade);
      }
      if (bestGrade.size > 0) {
        const flat = [];
        for (const [remId, grade] of bestGrade.entries()) {
          flat.push(remId, grade);
          validLinks++;
        }
        cleanRr[String(id)] = flat;
      }
    }
  }

  const out = {
    source: raw.source,
    authorProvenance: raw.authorProvenance || raw.source,
    chapters: raw.chapters,
    remedies: raw.remedies,
    rubrics: dedupRubrics,
    rr: cleanRr,
  };

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, zlib.gzipSync(JSON.stringify(out), { level: 6 }));
  return { chapters: out.chapters.length, rubrics: out.rubrics.length, links: validLinks };
}

// ============================================================================
// MODE 1: --type=italics-html (Boericke Repertory Grade-2 recovery)
// ============================================================================
if (args.type === 'italics-html') {
  const htmlDir = args.dir;
  if (!htmlDir || !fs.existsSync(htmlDir)) {
    throw new Error(`Missing --dir path (${htmlDir || 'none'})`);
  }

  const resolver = createRemedyResolver(WORK_DIR);
  const boerickePath = path.join(WORK_DIR, 'vitalis/data/etl/boericke-rep.json.gz');
  const boericke = JSON.parse(zlib.gunzipSync(fs.readFileSync(boerickePath)).toString('utf8'));

  // Build chapter name lookup
  const chapterIdByName = new Map();
  for (const c of boericke.chapters) {
    chapterIdByName.set(c.name.toLowerCase(), c.id);
  }
  const BOERICKE_FILE_CHAPTER_FALLBACK = {
    abdomen: 'Abdomen',
    circulatory: 'Circulatory System',
    ears: 'Ears',
    eyes: 'Eyes',
    face: 'Face',
    female: 'Female Sexual System',
    fever: 'Fever',
    general: 'Generalities',
    gums: 'Gums',
    head: 'Head',
    locomotor: 'Locomotor System',
    male: 'Male Sexual System',
    mind: 'Mind',
    modalities: 'Modalities',
    mouth: 'Mouth',
    nervous: 'Nervous System',
    nose: 'Nose',
    respiratory: 'Respiratory System',
    skin: 'Skin',
    stomach: 'Stomach',
    taste: 'Taste',
    teeth: 'Teeth',
    throat: 'Throat',
    tongue: 'Tongue',
    urinary: 'Urinary System',
  };

  // Index existing boericke rubrics per chapter by fullpath leaf & fullpath norm
  const rubricsByChapter = new Map(); // chapterId -> Array<{ id, fullpath, leaf, normFull, normLeaf, normHeadLeaf }>
  for (const tup of boericke.rubrics) {
    const [id, , , chapterId, fullpath, leaf] = tup;
    if (!rubricsByChapter.has(chapterId)) rubricsByChapter.set(chapterId, []);
    const segs = fullpath.split(',').map((s) => s.trim());
    const lastTwo = segs.length >= 2 ? segs.slice(-2).join(' ') : leaf;
    rubricsByChapter.get(chapterId).push({
      id,
      fullpath,
      leaf,
      normFull: normalizeMatchText(fullpath),
      normLeaf: normalizeMatchText(leaf),
      normLastTwo: normalizeMatchText(lastTwo),
    });
  }

  const htmlFiles = fs
    .readdirSync(htmlDir)
    .filter((f) => /\.htm$/i.test(f) && !/^(index|note)\.htm$/i.test(f))
    .sort();

  let htmlRubricsParsed = 0;
  let rubricsMatched = 0;
  let grade2Upgraded = 0;
  let grade2Inserted = 0;

  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(htmlDir, file), 'utf8');
    // Detect chapter name from title/header
    const titleMatch = html.match(/REPERTORY\s+by\s+Oscar[^-]+-\s*([^<\n]+)/i);
    const stem = file.replace(/\d*\.htm$/i, '').toLowerCase();
    const fallbackChap = BOERICKE_FILE_CHAPTER_FALLBACK[stem];
    let chapterName = fallbackChap || (titleMatch ? titleMatch[1].trim() : '');
    let chapterId = chapterIdByName.get(chapterName.toLowerCase());
    if (!chapterId && fallbackChap) chapterId = chapterIdByName.get(fallbackChap.toLowerCase());
    if (!chapterId) continue;

    const chapRubrics = rubricsByChapter.get(chapterId) || [];
    const byNormLeaf = new Map();
    const byNormLastTwo = new Map();
    for (const r of chapRubrics) {
      if (r.normLeaf) {
        if (!byNormLeaf.has(r.normLeaf)) byNormLeaf.set(r.normLeaf, []);
        byNormLeaf.get(r.normLeaf).push(r);
      }
      if (r.normLastTwo) {
        if (!byNormLastTwo.has(r.normLastTwo)) byNormLastTwo.set(r.normLastTwo, []);
        byNormLastTwo.get(r.normLastTwo).push(r);
      }
    }

    // Track current red section heading and scan paragraphs containing " -- "
    let currentMainHeading = '';
    const pBlocks = html.split(/(?=<p\b)/i);
    for (const block of pBlocks) {
      // Detect top-level uppercase red section heading (size="4" color="#ff0000")
      if (/color\s*=\s*["']?#ff0000["']?/i.test(block) && !block.includes(' -- ') && !/align\s*=\s*["']?center/i.test(block)) {
        const plain = stripHtmlToText(block).split('\n')[0]?.trim();
        if (plain && plain.length > 1 && plain.length < 80 && !/^(Previous|Next)/i.test(plain)) {
          currentMainHeading = plain;
        }
      }

      const sepIdx = block.indexOf(' -- ');
      if (sepIdx === -1) continue;

      const labelHtml = block.slice(0, sepIdx);
      const remedyHtml = block.slice(sepIdx + 4);
      const labelText = stripHtmlToText(labelHtml).replace(/\s+/g, ' ').trim();
      if (!labelText) continue;

      const runs = tokenizeFormattedSegments(remedyHtml);
      const gradedMap = parseGradedRemedyRuns(runs, resolver, 1);
      if (gradedMap.size === 0) continue;
      htmlRubricsParsed++;

      // Match onto boericke-rep rubric
      const normLabel = normalizeMatchText(labelText);
      const normWithHead = currentMainHeading ? normalizeMatchText(`${currentMainHeading} ${labelText}`) : normLabel;

      let targets = byNormLastTwo.get(normWithHead);
      if (!targets || targets.length === 0) {
        targets = byNormLeaf.get(normLabel);
      }
      if (!targets || targets.length === 0) {
        // Prefix/substring fallback within same chapter
        targets = chapRubrics.filter(
          (r) =>
            (normLabel.length >= 4 && r.normLeaf === normLabel) ||
            (normLabel.length >= 8 && (r.normLeaf.startsWith(normLabel) || normLabel.startsWith(r.normLeaf)))
        );
      }
      if (!targets || targets.length === 0) continue;

      const target = targets[0];
      rubricsMatched++;
      const key = String(target.id);
      const arr = Array.isArray(boericke.rr[key]) ? [...boericke.rr[key]] : [];
      const existing = new Map();
      for (let i = 0; i < arr.length; i += 2) {
        existing.set(arr[i], arr[i + 1]);
      }

      for (const [remId, htmlGrade] of gradedMap.entries()) {
        if (htmlGrade >= 2) {
          const prev = existing.get(remId);
          if (prev === undefined) {
            existing.set(remId, htmlGrade);
            grade2Inserted++;
          } else if (htmlGrade > prev) {
            existing.set(remId, htmlGrade);
            grade2Upgraded++;
          }
        }
      }

      const nextFlat = [];
      for (const [remId, g] of existing.entries()) {
        nextFlat.push(remId, g);
      }
      boericke.rr[key] = nextFlat;
    }
  }

  let totalG1 = 0;
  let totalG2 = 0;
  for (const arr of Object.values(boericke.rr)) {
    for (let i = 1; i < arr.length; i += 2) {
      if (arr[i] >= 2) totalG2++;
      else totalG1++;
    }
  }

  boericke.source =
    'Clinical Repertory by Oscar E. Boericke, M.D. (9th Ed. + Public-Domain HTML Grade-2 Italics)';
  boericke.authorProvenance = 'Oscar E. Boericke, M.D. (homeoint.org/books4/boerirep public-domain HTML)';

  fs.writeFileSync(boerickePath, zlib.gzipSync(JSON.stringify(boericke), { level: 6 }));
  if (args['dump-json']) {
    fs.mkdirSync(path.dirname(args['dump-json']), { recursive: true });
    fs.writeFileSync(args['dump-json'], JSON.stringify(boericke), 'utf8');
  }

  console.log(
    `Boericke italics-html import complete: ${htmlRubricsParsed} HTML rubrics parsed, ${rubricsMatched} matched -> ${grade2Upgraded} upgraded to Grade 2, ${grade2Inserted} inserted at Grade 2 (totals: G1=${totalG1}, G2=${totalG2})`
  );
  process.exit(0);
}

// ============================================================================
// MODE 2: --type=boger-html (C.M. Boger's Synoptic Key Repertory -> licensed-json)
// ============================================================================
if (args.type === 'boger-html') {
  const htmlDir = args.dir;
  if (!htmlDir || !fs.existsSync(htmlDir)) {
    throw new Error(`Missing --dir path (${htmlDir || 'none'})`);
  }

  const resolver = createRemedyResolver(WORK_DIR);

  // Also parse Boger's listremrep.htm for exact Boger-specific abbrev -> canonical remedy name mappings
  const listRemRepPath = path.join(htmlDir, 'listremrep.htm');
  const bogerAbbrevMap = new Map();
  if (fs.existsSync(listRemRepPath)) {
    const lrHtml = fs.readFileSync(listRemRepPath, 'utf8');
    const rowRe = /<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
    let rm;
    while ((rm = rowRe.exec(lrHtml)) !== null) {
      const abbrev = stripHtmlToText(rm[1]).replace(/\s+/g, ' ').trim();
      const full = stripHtmlToText(rm[2]).replace(/\s+/g, ' ').trim();
      if (!abbrev || /^abbreviation$/i.test(abbrev)) continue;
      const target = resolver.resolve(abbrev) || resolver.resolve(full);
      if (target) {
        bogerAbbrevMap.set(abbrev.toLowerCase(), target);
        bogerAbbrevMap.set(abbrev.toLowerCase().replace(/\.$/, ''), target);
      }
    }
  }

  const bogerResolver = {
    remedies: resolver.remedies,
    byId: resolver.byId,
    resolve(rawStr) {
      const trimmed = decodeHtmlEntities(String(rawStr || ''))
        .replace(/Æ/g, 'Ae')
        .replace(/æ/g, 'ae')
        .replace(/Œ/g, 'Oe')
        .replace(/œ/g, 'oe')
        .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9.]+$/g, '')
        .trim();
      if (!trimmed) return null;
      const lc = trimmed.toLowerCase();
      return (
        bogerAbbrevMap.get(lc) ||
        bogerAbbrevMap.get(lc.replace(/\.$/, '')) ||
        resolver.resolve(trimmed)
      );
    },
  };

  // Extract official chapter order from index.htm (exclude non-repertory files & str-* if wanted? Include repertory chapters time..sweat + Supplemental Table)
  const indexHtml = fs.readFileSync(path.join(htmlDir, 'index.htm'), 'utf8');
  const linkMatches = [...indexHtml.matchAll(/href\s*=\s*["']([^"']+\.htm)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => ({
      file: m[1].trim(),
      title: stripHtmlToText(m[2]).replace(/\s+/g, ' ').trim(),
    }))
    .filter(
      (item) =>
        !item.file.startsWith('..') &&
        !/^(foreword|listremrep|listrem|duration|complement|antagon)\.htm$/i.test(item.file)
    );

  // Deduplicate chapter files keeping all core chapters + grouping str-*.htm into Supplemental Reference Table chapter
  const chapters = [];
  const chapFileGroups = [];
  const seenFiles = new Set();
  const strFiles = [];

  for (const item of linkMatches) {
    if (seenFiles.has(item.file)) continue;
    seenFiles.add(item.file);
    if (/^str-[a-z]\.htm$/i.test(item.file)) {
      strFiles.push(item.file);
      continue;
    }
    const id = chapters.length + 1;
    const cleanTitle = item.title
      .replace(/\.$/, '')
      .replace(/;/g, '/')
      .replace(/\s+/g, ' ')
      .trim();
    chapters.push({ id, name: cleanTitle });
    chapFileGroups.push({ chapterId: id, files: [item.file] });
  }
  if (strFiles.length > 0) {
    const id = chapters.length + 1;
    chapters.push({ id, name: 'SYNOPTIC REFERENCE TABLE' });
    chapFileGroups.push({ chapterId: id, files: strFiles });
  }

  let nextRubricId = 2500001;
  const rubrics = [];
  const rr = {};
  const pathLookupByChapter = new Map(); // chapterId -> Map(lowerFullPath -> rubricTuple)
  const childCountById = new Map();
  const gradeCounts = { 1: 0, 2: 0, 3: 0 };

  function ensureRubricNode(chapterId, fullParts, gradedMap) {
    if (!pathLookupByChapter.has(chapterId)) pathLookupByChapter.set(chapterId, new Map());
    const lookup = pathLookupByChapter.get(chapterId);

    let motherId = -1;
    for (let i = 0; i < fullParts.length; i++) {
      const subParts = fullParts.slice(0, i + 1);
      const fullpath = subParts.join(', ');
      const lowerKey = fullpath.toLowerCase();
      let node = lookup.get(lowerKey);
      if (!node) {
        const id = nextRubricId++;
        const leaf = subParts[subParts.length - 1];
        node = [id, motherId, 0, chapterId, fullpath, leaf, 0];
        rubrics.push(node);
        lookup.set(lowerKey, node);
        if (motherId > 0) {
          childCountById.set(motherId, (childCountById.get(motherId) || 0) + 1);
        }
      }
      motherId = node[0];

      if (i === fullParts.length - 1 && gradedMap && gradedMap.size > 0) {
        const key = String(node[0]);
        const prevArr = rr[key] || [];
        const merged = new Map();
        for (let k = 0; k < prevArr.length; k += 2) merged.set(prevArr[k], prevArr[k + 1]);
        for (const [remId, g] of gradedMap.entries()) {
          const prev = merged.get(remId) || 0;
          if (g > prev) merged.set(remId, g);
        }
        const flat = [];
        for (const [remId, g] of merged.entries()) {
          flat.push(remId, g);
        }
        rr[key] = flat;
      }
    }
  }

  for (const grp of chapFileGroups) {
    for (const file of grp.files) {
      const filePath = path.join(htmlDir, file);
      if (!fs.existsSync(filePath)) continue;
      const html = fs.readFileSync(filePath, 'utf8');

      // Find each rubric block: bold heading ending in ":" followed by blockquote containing remedies
      // Strategy: split at bold rubric header <p>...:</p> inside body
      const bodyStart = html.search(/<p[^>]*align\s*=\s*["']?center["']?[^>]*>/i);
      const slice = bodyStart >= 0 ? html.slice(bodyStart) : html;

      // Pair headings `...:</p>` inside <b> blocks with following <blockquote>...</blockquote> remedy blocks
      const segRe = /(<p[^>]*>[\s\S]*?<\/p>)([\s\S]*?)(?=<p[^>]*>(?:<[^>]+>\s*)*[A-Za-z][^<]*:|<\/body>|$)/gi;
      // More reliable linear scan across `<blockquote` / heading paragraphs:
      const headingRe = /<b>(?:<font[^>]*>)*\s*<p[^>]*>([\s\S]*?)<\/p>([\s\S]*?)(?=<b>(?:<font[^>]*>)*\s*<p[^>]*>|<\/body>|$)/gi;

      // Match innermost <p>...:</p> headings immediately before <blockquote><blockquote>remedies</blockquote></blockquote>
      const rubricPairRe =
        /<p\b[^>]*>((?:(?!<p\b)[\s\S])*?:(?:\s*&nbsp;)?)\s*<\/p>\s*<blockquote>\s*<blockquote>([\s\S]*?)<\/blockquote>\s*<\/blockquote>/gi;
      let m;
      while ((m = rubricPairRe.exec(slice)) !== null) {
        const rawHeading = stripHtmlToText(m[1])
          .replace(/:\s*$/, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!rawHeading || rawHeading.length < 2 || /Presented by M[ée]di-T/i.test(rawHeading)) continue;

        const bodyHtml = m[2];
        const runs = tokenizeFormattedSegments(bodyHtml);
        const gradedMap = parseGradedRemedyRuns(runs, bogerResolver, 1);
        if (gradedMap.size === 0) continue;

        const parts = rawHeading
          .split(/\s*,\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length === 0) continue;
        ensureRubricNode(grp.chapterId, parts, gradedMap);
      }
    }
  }

  // Finalize mother flags & child counts + compute grade totals & remedy rubric totals
  const remTotals = {};
  for (const node of rubrics) {
    const cnt = childCountById.get(node[0]) || 0;
    node[6] = cnt;
    node[2] = cnt > 0 ? 1 : 0;
  }
  for (const flat of Object.values(rr)) {
    for (let i = 0; i < flat.length; i += 2) {
      const remId = flat[i];
      const g = flat[i + 1];
      gradeCounts[g] = (gradeCounts[g] || 0) + 1;
      remTotals[remId] = (remTotals[remId] || 0) + 1;
    }
  }

  const bogerDataset = {
    source: 'A Synoptic Key of the Materia Medica — C. M. Boger, M.D. (Public Domain HTML, 3 Grades)',
    authorProvenance: 'Cyrus Maxwell Boger, M.D. (homeoint.org/books2/bogersyn public-domain HTML)',
    chapters,
    remedies: resolver.remedies,
    remedyRubricTotals: remTotals,
    rubrics,
    rr,
  };

  if (args['dump-json']) {
    fs.mkdirSync(path.dirname(args['dump-json']), { recursive: true });
    fs.writeFileSync(args['dump-json'], JSON.stringify(bogerDataset), 'utf8');
  }

  const target = args.target || path.join(WORK_DIR, 'vitalis/data/etl/boger-rep.json.gz');
  const summary = validateAndWriteLicensedJson(bogerDataset, target);
  console.log(
    `Boger Synoptic Key import complete -> ${target}: ${summary.chapters} chapters, ${summary.rubrics} rubrics, ${summary.links} graded mappings (G3=${gradeCounts[3]}, G2=${gradeCounts[2]}, G1=${gradeCounts[1]})`
  );
  process.exit(0);
}

// ============================================================================
// MODE 3: --type=licensed-json
// ============================================================================
if (args.type === 'licensed-json') {
  if (!args.file || !fs.existsSync(args.file)) throw new Error('Missing --file path');
  const raw = JSON.parse(fs.readFileSync(args.file, 'utf8'));
  const target = args.target || 'vitalis/data/etl/licensed-rep.json.gz';
  const summary = validateAndWriteLicensedJson(raw, target);
  console.log(
    `Imported validated JSON (${summary.chapters} chapters, ${summary.rubrics} rubrics, ${summary.links} links) -> ${target}`
  );
  process.exit(0);
}

// ============================================================================
// MODE 4: --type=hpus-csv
// ============================================================================
if (args.type === 'hpus-csv') {
  if (!args.file || !fs.existsSync(args.file)) throw new Error('Missing --file path');
  const resolver = createRemedyResolver(WORK_DIR);
  const taxPath = path.join(WORK_DIR, 'vitalis/data/runtime/remedy-taxonomy.json.gz');
  const tax = JSON.parse(zlib.gunzipSync(fs.readFileSync(taxPath)).toString('utf8'));
  tax.entries = tax.entries || {};

  const lines = fs.readFileSync(args.file, 'utf8').split(/\r?\n/).filter(Boolean);
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  let updated = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const row = Object.fromEntries(headers.map((h, idx) => [h, cols[idx] || '']));
    const rem = resolver.resolve(row.abbrev || row.remedy || row.latin_name);
    if (!rem) continue;
    const key = String(rem.id);
    const prev = tax.entries[key] || { kingdom: null, family: null, source: null };
    tax.entries[key] = {
      ...prev,
      kingdom: row.kingdom || prev.kingdom,
      family: row.family || prev.family,
      source: row.pharmacopoeia_status || row.source || prev.source || 'HPUS CSV',
      thermal: row.thermal || prev.thermal,
    };
    updated++;
  }
  fs.writeFileSync(taxPath, zlib.gzipSync(JSON.stringify(tax), { level: 6 }));
  console.log(`Merged ${updated} HPUS CSV rows into ${taxPath}`);
  process.exit(0);
}

throw new Error(`Unknown --type=${args.type}`);
