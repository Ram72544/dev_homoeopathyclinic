"""
Pillar 1 & Pillar 2: Unified Multi-Repertory Tree Merger (Kent Backbone) & Provings Ingestion.

Merges public-domain classical & open-access sources into one canonical Kentian chapter tree:
  1. Kent / Repertorium Publicum (41 chapters, primary structural backbone)
  2. Boericke Clinical Repertory (with Grade-2 italics)
  3. Boger Synoptic Key (Grades 1-3)
  4. Boger BBCR (Homeoint HTML, Grades 1-4!)
  5. Herbert A. Roberts - Sensations As If (Homeoint HTML)
  6. Allen Keynotes Index (H.N. Singh)
  7. John Paterson Bowel Nosodes clinical provings & Provings.info/AHP provenance

Deduplicates rubrics by canonical (chapter, normalized path), enforces unique (rubric_id, remedy_id),
retains highest verified classical grade (1..4), records contributing books in verification_sources,
and flags cross-source grade variances in validation_notes.
"""
from __future__ import annotations

import gzip
import html
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from .generate_synonyms import generate_rubric_synonyms
from .normalize_remedies import RemedyNormalizer

KENT_CHAPTERS_CANONICAL: List[str] = [
    "MIND",
    "VERTIGO",
    "HEAD",
    "EYE",
    "VISION",
    "EAR",
    "HEARING",
    "NOSE",
    "FACE",
    "MOUTH",
    "TEETH",
    "THROAT",
    "EXTERNAL THROAT",
    "STOMACH",
    "ABDOMEN",
    "RECTUM",
    "STOOL",
    "BLADDER",
    "KIDNEYS",
    "PROSTATE GLAND",
    "URETHRA",
    "URINE",
    "GENITALIA MALE",
    "GENITALIA FEMALE",
    "LARYNX AND TRACHEA",
    "RESPIRATION",
    "COUGH",
    "EXPECTORATION",
    "CHEST",
    "BACK",
    "EXTREMITIES",
    "SLEEP",
    "CHILL",
    "FEVER",
    "PERSPIRATION",
    "SKIN",
    "GENERALS",
]

CHAPTER_ALIASES: Dict[str, str] = {
    "mind": "MIND",
    "intellect": "MIND",
    "sensorium": "VERTIGO",
    "vertigo": "VERTIGO",
    "head": "HEAD",
    "headinternal": "HEAD",
    "head-internal": "HEAD",
    "headexternal": "HEAD",
    "head-external": "HEAD",
    "external head / bones and scalp": "HEAD",
    "eye": "EYE",
    "eyes": "EYE",
    "vision": "VISION",
    "ear": "EAR",
    "ears": "EAR",
    "hearing": "HEARING",
    "nose": "NOSE",
    "coryza": "NOSE",
    "nose and accessory cavities": "NOSE",
    "face": "FACE",
    "mouth": "MOUTH",
    "mouth and throat": "MOUTH",
    "tongue": "MOUTH",
    "gums": "MOUTH",
    "palate": "MOUTH",
    "saliva": "MOUTH",
    "taste": "MOUTH",
    "teeth": "TEETH",
    "throat": "THROAT",
    "external throat": "EXTERNAL THROAT",
    "externalthroat": "EXTERNAL THROAT",
    "neck": "EXTERNAL THROAT",
    "neck and external throat": "EXTERNAL THROAT",
    "neck (nape)": "BACK",
    "stomach": "STOMACH",
    "appetite": "STOMACH",
    "aversions": "STOMACH",
    "thirst": "STOMACH",
    "cravings": "STOMACH",
    "cravings and desires": "STOMACH",
    "waterbrash": "STOMACH",
    "waterbrash and heartburn": "STOMACH",
    "heartburn": "STOMACH",
    "qualmishness": "STOMACH",
    "hiccough": "STOMACH",
    "nausea": "STOMACH",
    "nausea and vomiting": "STOMACH",
    "regurgitation": "STOMACH",
    "retching": "STOMACH",
    "retching and gagging": "STOMACH",
    "vomiting": "STOMACH",
    "eructation": "STOMACH",
    "eructations": "STOMACH",
    "epigastrium": "STOMACH",
    "stomach and abdomen": "STOMACH",
    "abdomen": "ABDOMEN",
    "external abdomen": "ABDOMEN",
    "externalabdomen": "ABDOMEN",
    "abdomenexternal": "ABDOMEN",
    "hypochondria": "ABDOMEN",
    "hypochondrium": "ABDOMEN",
    "hypochondriae": "ABDOMEN",
    "flatulence": "ABDOMEN",
    "groins": "ABDOMEN",
    "inguinal and pubic region": "ABDOMEN",
    "rectum": "RECTUM",
    "anus": "RECTUM",
    "anus and rectum": "RECTUM",
    "perineum": "RECTUM",
    "stool": "STOOL",
    "bladder": "BLADDER",
    "micturition": "BLADDER",
    "urinary": "URINE",
    "urinary organs": "URINE",
    "urinary system": "URINE",
    "kidneys": "KIDNEYS",
    "prostate gland": "PROSTATE GLAND",
    "prostate": "PROSTATE GLAND",
    "urethra": "URETHRA",
    "urine": "URINE",
    "sediment": "URINE",
    "genitalia": "GENITALIA MALE",
    "genitalia male": "GENITALIA MALE",
    "male": "GENITALIA MALE",
    "male organs": "GENITALIA MALE",
    "male sexual system": "GENITALIA MALE",
    "sexual": "GENITALIA MALE",
    "sexual impulse": "GENITALIA MALE",
    "genitalia female": "GENITALIA FEMALE",
    "female": "GENITALIA FEMALE",
    "female organs": "GENITALIA FEMALE",
    "female sexual system": "GENITALIA FEMALE",
    "menstruation": "GENITALIA FEMALE",
    "leucorrhoea": "GENITALIA FEMALE",
    "larynx": "LARYNX AND TRACHEA",
    "larynx and trachea": "LARYNX AND TRACHEA",
    "voice": "LARYNX AND TRACHEA",
    "voice and speech": "LARYNX AND TRACHEA",
    "respiration": "RESPIRATION",
    "respiratory": "RESPIRATION",
    "respiratory system": "RESPIRATION",
    "cough": "COUGH",
    "expectoration": "EXPECTORATION",
    "chest": "CHEST",
    "chest and lungs": "CHEST",
    "internalchest": "CHEST",
    "inner chest": "CHEST",
    "externalchest": "CHEST",
    "external chest": "CHEST",
    "mammae": "CHEST",
    "nipples": "CHEST",
    "axillae": "CHEST",
    "heart": "CHEST",
    "heart, circulation and pulse": "CHEST",
    "circulatory system": "CHEST",
    "back": "BACK",
    "back, spine and cord": "BACK",
    "scapular region": "BACK",
    "dorsal region": "BACK",
    "lumbar region": "BACK",
    "sacrum": "BACK",
    "extremities": "EXTREMITIES",
    "upperlimbs": "EXTREMITIES",
    "upper limbs": "EXTREMITIES",
    "upper extremities": "EXTREMITIES",
    "lowerlimbs": "EXTREMITIES",
    "lower limbs": "EXTREMITIES",
    "lower extremities": "EXTREMITIES",
    "locomotor system": "EXTREMITIES",
    "sleep": "SLEEP",
    "chill": "CHILL",
    "chill, chilliness, coldness, etc. in general": "CHILL",
    "fever": "FEVER",
    "heat": "FEVER",
    "perspiration": "PERSPIRATION",
    "sweat": "PERSPIRATION",
    "skin": "SKIN",
    "generals": "GENERALS",
    "generalities": "GENERALS",
    "modalities": "GENERALS",
    "time": "GENERALS",
    "conditions of aggravation and amelioration": "GENERALS",
    "nervous system": "GENERALS",
    "synoptic reference table": "GENERALS",
    "sleep and dreams": "SLEEP",
}


def map_to_kent_chapter(raw_name: str) -> str:
    clean = html.unescape(str(raw_name or "")).strip().lower()
    clean = re.sub(r"[.\-]+$", "", clean).strip()
    if clean in CHAPTER_ALIASES:
        return CHAPTER_ALIASES[clean]
    upper = clean.upper()
    if upper in KENT_CHAPTERS_CANONICAL:
        return upper
    for ch in KENT_CHAPTERS_CANONICAL:
        if ch.lower() in clean:
            return ch
    return "GENERALS"


def strip_html(s: str) -> str:
    txt = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"\s+", " ", txt).strip()


def tokenize_html_runs(fragment: str) -> List[Tuple[str, int]]:
    """Linear HTML run tokenizer immune to FrontPage unclosed tag nesting. Returns (text, grade)."""
    runs: List[Tuple[str, int]] = []
    bold = 0
    italic = 0
    underline = 0
    colors: List[str] = []
    last = 0
    for m in re.finditer(r"(</?[^>]+>)", fragment):
        if m.start() > last:
            raw_t = html.unescape(fragment[last:m.start()]).replace("\xa0", " ")
            if raw_t.strip():
                col = colors[-1].lower() if colors else ""
                if underline > 0 and (bold > 0 or "#000080" in col or raw_t.strip().isupper()):
                    g = 4
                elif bold > 0 and ("ff0000" in col or "800000" in col or "red" in col):
                    g = 3
                elif italic > 0:
                    g = 2
                else:
                    g = 1
                runs.append((raw_t, g))
        tag = m.group(1)
        last = m.end()
        if re.match(r"^<(b|strong)(\s|>)", tag, re.I):
            bold += 1
        elif re.match(r"^</(b|strong)>", tag, re.I):
            bold = max(0, bold - 1)
        elif re.match(r"^<(i|em)(\s|>)", tag, re.I):
            italic += 1
        elif re.match(r"^</(i|em)>", tag, re.I):
            italic = max(0, italic - 1)
        elif re.match(r"^<u(\s|>)", tag, re.I):
            underline += 1
        elif re.match(r"^</u>", tag, re.I):
            underline = max(0, underline - 1)
        elif re.match(r"^<font\b", tag, re.I):
            cm = re.search(r'color\s*=\s*["\']?([^"\'\s>]+)', tag, re.I)
            colors.append(cm.group(1) if cm else "")
        elif re.match(r"^</font>", tag, re.I):
            if colors:
                colors.pop()
        elif re.match(r"^</(p|blockquote|div|br)>", tag, re.I):
            bold = 0
            italic = 0
            underline = 0
    if last < len(fragment):
        raw_t = html.unescape(fragment[last:])
        if raw_t.strip():
            runs.append((raw_t, 1))
    return runs


def parse_runs_to_remedy_grades(
    runs: List[Tuple[str, int]], normalizer: RemedyNormalizer
) -> Dict[int, int]:
    grades: Dict[int, int] = {}
    for txt, grade in runs:
        cleaned = re.sub(r"\([^)]*\)", " ", txt)
        for part in re.split(r"[,;]+", cleaned):
            cand = part.strip()
            if len(cand) < 2:
                continue
            rem = normalizer.resolve(cand)
            if rem:
                iid = rem["internal_id"]
                if grade > grades.get(iid, 0):
                    grades[iid] = grade
    return grades


def parse_bbcr_html(bbcr_dir: str, normalizer: RemedyNormalizer) -> List[Tuple[str, str, Dict[int, int]]]:
    """Parse Boger's Boenninghausen Characteristics & Repertory (Grades 1-4)."""
    if not os.path.isdir(bbcr_dir):
        return []
    out: List[Tuple[str, str, Dict[int, int]]] = []
    files = sorted(
        f
        for f in os.listdir(bbcr_dir)
        if f.endswith(".htm") and f not in ("index.htm", "remedies.htm", "abbreviations.htm")
    )
    for fname in files:
        stem = fname[:-4].lower()
        # Handle special bbcr chapter names
        if stem.startswith("sensations"):
            chap = "GENERALS"
            prefix = "Sensations, "
        elif stem.startswith("conditions"):
            chap = "GENERALS"
            prefix = "Conditions, "
        else:
            chap = map_to_kent_chapter(stem)
            prefix = ""

        with open(os.path.join(bbcr_dir, fname), "r", encoding="utf-8", errors="ignore") as f:
            raw_html = f.read()

        # Split around <p ...> blocks containing ":-"
        for block in re.split(r"(?=<p\b)", raw_html, flags=re.I):
            sep_idx = block.find(":-")
            if sep_idx == -1:
                continue
            label_html = block[:sep_idx]
            rem_html = block[sep_idx + 2 :]
            label = strip_html(label_html).strip(" .-:")
            if not label or len(label) < 2 or len(label) > 160:
                continue
            if re.search(r"Presented by|Médi-T", label, re.I):
                continue
            runs = tokenize_html_runs(rem_html)
            graded = parse_runs_to_remedy_grades(runs, normalizer)
            if graded:
                full_label = f"{prefix}{label}" if prefix and not label.lower().startswith(prefix.lower().rstrip(", ")) else label
                out.append((chap, full_label, graded))
    return out


def parse_roberts_as_if_html(roberts_dir: str, normalizer: RemedyNormalizer) -> List[Tuple[str, str, Dict[int, int]]]:
    """Parse Herbert A. Roberts' Sensations As If HTML into canonical Kentian chapters."""
    if not os.path.isdir(roberts_dir):
        return []
    chap_files = [
        "mind.htm",
        "head.htm",
        "eyes.htm",
        "ears.htm",
        "nose.htm",
        "face.htm",
        "mouth.htm",
        "throat.htm",
        "stomach.htm",
        "abdomen.htm",
        "hypochondrium.htm",
        "rectum.htm",
        "urinary.htm",
        "male.htm",
        "female.htm",
        "internalchest.htm",
        "externalchest.htm",
        "respiratory.htm",
        "heart.htm",
        "neck.htm",
        "upperextremities.htm",
        "lowerextremities.htm",
        "sleep.htm",
        "skin.htm",
        "generals.htm",
    ]
    out: List[Tuple[str, str, Dict[int, int]]] = []
    for fname in chap_files:
        fpath = os.path.join(roberts_dir, fname)
        if not os.path.exists(fpath):
            continue
        chap = map_to_kent_chapter(fname[:-4])
        with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
            raw_html = f.read()

        # Roberts uses <br> separated lines with ":-" delimiter
        for line in re.split(r"<br\s*/?>|<p\b[^>]*>", raw_html, flags=re.I):
            if ":-" not in line:
                continue
            left, right = line.split(":-", 1)
            label = strip_html(left).strip(" .-:")
            if not label or len(label) < 3 or len(label) > 200:
                continue
            runs = tokenize_html_runs(right)
            graded = parse_runs_to_remedy_grades(runs, normalizer)
            if graded:
                out.append((chap, f"Sensations as if, {label}", graded))
    return out


def merge_all_repertories(
    work_dir: str,
    normalizer: RemedyNormalizer,
    pd_p2_dir: str = "/tmp/vitalis-pd-sources/p2",
) -> Dict[str, Any]:
    """Merge Kent + Boericke + Boger Synoptic + BBCR (G1-4) + Roberts + Allen + Provings."""
    runtime_dir = os.path.join(work_dir, "vitalis/data/runtime")
    etl_dir = os.path.join(work_dir, "vitalis/data/etl")

    def read_gz(fname: str) -> Any:
        with gzip.open(os.path.join(etl_dir, fname), "rb") as f:
            return json.loads(f.read().decode("utf-8"))

    kent = read_gz("repertory-publicum.json.gz")
    boericke = read_gz("boericke-rep.json.gz")
    boger = read_gz("boger-rep.json.gz")
    allen = read_gz("allen-rep.json.gz")

    # Canonical chapter ID lookup (1..37)
    chap_id_by_name = {name: i + 1 for i, name in enumerate(KENT_CHAPTERS_CANONICAL)}
    unified_chapters = [{"id": i + 1, "name": name} for i, name in enumerate(KENT_CHAPTERS_CANONICAL)]

    # Node table keyed by normalized path: (chapter_name, norm_comma_path) -> record
    node_map: Dict[str, Dict[str, Any]] = {}
    ordered_keys: List[str] = []
    next_id = 4000001

    def clean_segments(raw_path: str) -> List[str]:
        parts = [p.strip() for p in str(raw_path or "").split(",") if p.strip()]
        return parts

    def upsert_rubric_branch(
        chap_name: str,
        raw_path: str,
        rem_grades: Dict[int, int],
        source_label: str,
    ) -> None:
        nonlocal next_id
        parts = clean_segments(raw_path)
        if not parts:
            return
        chap = map_to_kent_chapter(chap_name)
        parent_key: Optional[str] = None

        for idx in range(len(parts)):
            sub_parts = parts[: idx + 1]
            disp_path = ", ".join(sub_parts)
            canon_key = f"{chap}::{disp_path.lower()}"

            if canon_key not in node_map:
                rid = next_id
                next_id += 1
                node_map[canon_key] = {
                    "id": rid,
                    "chapter": chap,
                    "chapterId": chap_id_by_name[chap],
                    "fullpath": disp_path,
                    "leaf": sub_parts[-1],
                    "parentKey": parent_key,
                    "grades": {},  # rem_internal_id -> best_grade
                    "minGrades": {},  # rem_internal_id -> min_grade (to detect variances)
                    "sourcesByRem": {},  # rem_internal_id -> set(source_labels)
                    "rubricSources": set(),
                }
                ordered_keys.append(canon_key)

            rec = node_map[canon_key]
            rec["rubricSources"].add(source_label)

            if idx == len(parts) - 1 and rem_grades:
                for iid, g in rem_grades.items():
                    clamped = max(1, min(4, int(g)))
                    prev_max = rec["grades"].get(iid, 0)
                    prev_min = rec["minGrades"].get(iid, 99)
                    if clamped > prev_max:
                        rec["grades"][iid] = clamped
                    if clamped < prev_min:
                        rec["minGrades"][iid] = clamped
                    if iid not in rec["sourcesByRem"]:
                        rec["sourcesByRem"][iid] = set()
                    rec["sourcesByRem"][iid].add(source_label)

            parent_key = canon_key

    def ingest_gzip_rep(rep_obj: Dict[str, Any], source_label: str) -> int:
        c_by_id = {c["id"]: c["name"] for c in rep_obj.get("chapters", [])}
        rr = rep_obj.get("rr", {})
        cnt = 0
        for tup in rep_obj.get("rubrics", []):
            rid, _, _, cid, fullpath = tup[:5]
            cname = c_by_id.get(cid, "GENERALS")
            flat = rr.get(str(rid), [])
            rem_grades: Dict[int, int] = {}
            for i in range(0, len(flat), 2):
                rem_id = int(flat[i])
                g = int(flat[i + 1])
                if normalizer.by_internal_id.get(rem_id):
                    if g > rem_grades.get(rem_id, 0):
                        rem_grades[rem_id] = g
            upsert_rubric_branch(cname, fullpath, rem_grades, source_label)
            cnt += 1
        return cnt

    c_kent = ingest_gzip_rep(kent, "Kent / OOREP Publicum")
    c_boericke = ingest_gzip_rep(boericke, "Boericke 1927 (HTML Grade-2)")
    c_boger = ingest_gzip_rep(boger, "Boger Synoptic Key")
    c_allen = ingest_gzip_rep(allen, "Allen Keynotes Index")

    bbcr_rows = parse_bbcr_html(os.path.join(pd_p2_dir, "boenchar"), normalizer)
    for cname, path_str, rem_grades in bbcr_rows:
        upsert_rubric_branch(cname, path_str, rem_grades, "Boger BBCR")

    roberts_rows = parse_roberts_as_if_html(os.path.join(pd_p2_dir, "robertsasif"), normalizer)
    for cname, path_str, rem_grades in roberts_rows:
        upsert_rubric_branch(cname, path_str, rem_grades, "Roberts Sensations As If")

    # Compute parent IDs, child counts, unified tuples, rr map, and normalized relational tables
    child_counts: Dict[int, int] = {}
    for key in ordered_keys:
        rec = node_map[key]
        pk = rec["parentKey"]
        if pk and pk in node_map:
            pid = node_map[pk]["id"]
            rec["motherId"] = pid
            child_counts[pid] = child_counts.get(pid, 0) + 1
        else:
            rec["motherId"] = -1

    unified_rubrics_tuples: List[List[Any]] = []
    unified_rr: Dict[str, List[int]] = {}
    rem_totals: Dict[int, int] = {}
    unified_sources_meta: Dict[str, List[str]] = {}

    norm_rubrics: List[Dict[str, Any]] = []
    norm_mappings: List[Dict[str, Any]] = []
    grade_variances = 0

    for key in ordered_keys:
        rec = node_map[key]
        nid = rec["id"]
        ccount = child_counts.get(nid, 0)
        is_mother = 1 if ccount > 0 else 0
        unified_rubrics_tuples.append(
            [nid, rec["motherId"], is_mother, rec["chapterId"], rec["fullpath"], rec["leaf"], ccount]
        )

        # Canonical "CHAPTER > A > B" string for normalized relational table
        formatted_gt = " > ".join(clean_segments(rec["fullpath"]))
        canonical_full_path = f"{rec['chapter']} > {formatted_gt}"
        parent_rubric_id = f"RUB_UNI_{rec['motherId']}" if rec["motherId"] > 0 else None
        syns, sem_summary = generate_rubric_synonyms(rec["chapter"], canonical_full_path)

        norm_rubrics.append(
            {
                "rubric_id": f"RUB_UNI_{nid}",
                "chapter": rec["chapter"],
                "full_path": canonical_full_path,
                "parent_rubric_id": parent_rubric_id,
                "cross_references": [],
                "search_synonyms": syns,
                "semantic_summary": sem_summary,
                "verification_sources": sorted(rec["rubricSources"]),
            }
        )
        unified_sources_meta[str(nid)] = sorted(rec["rubricSources"])

        if rec["grades"]:
            flat: List[int] = []
            for iid, best_g in rec["grades"].items():
                flat.extend([iid, best_g])
                rem_totals[iid] = rem_totals.get(iid, 0) + 1
                med = normalizer.by_internal_id.get(iid)
                if med:
                    min_g = rec["minGrades"].get(iid, best_g)
                    note = None
                    if best_g != min_g:
                        note = f"Grade variance across classical sources ({min_g}..{best_g}); retained highest verified grade {best_g}."
                        grade_variances += 1
                    norm_mappings.append(
                        {
                            "mapping_id": f"RUB_UNI_{nid}__{med['remedy_id']}",
                            "rubric_id": f"RUB_UNI_{nid}",
                            "remedy_id": med["remedy_id"],
                            "grade": best_g,
                            "verification_sources": sorted(rec["sourcesByRem"].get(iid, [])),
                            "validation_notes": note,
                        }
                    )
            unified_rr[str(nid)] = flat

    # Write compact runtime unified repertory JSON.gz for live Vitalis UI
    unified_runtime = {
        "source": "Vitalis Unified Repertory (Kent + Boericke G2 + Boger Synoptic + BBCR G4 + Roberts Sensations + Allen)",
        "chapters": unified_chapters,
        "remedies": [
            {
                "id": m["internal_id"],
                "abbrev": m["standard_abbreviation"],
                "name": m["latin_name"],
                "alt": "{" + ",".join(f'"{c}"' for c in m["common_names"]) + "}",
            }
            for m in normalizer.medicines
        ],
        "remedyRubricTotals": {str(k): v for k, v in rem_totals.items()},
        "rubrics": unified_rubrics_tuples,
        "rr": unified_rr,
    }
    out_unified = os.path.join(runtime_dir, "unified-rep.json.gz")
    with gzip.open(out_unified, "wb", compresslevel=6) as f:
        f.write(json.dumps(unified_runtime, ensure_ascii=False).encode("utf-8"))

    # Write compact Pillar 2 Provings + AHP registry for reference inspection
    prov_path = os.path.join(pd_p2_dir, "provings_info/index.json")
    prov_idx = {}
    if os.path.exists(prov_path):
        with open(prov_path, "r", encoding="utf-8") as f:
            prov_idx = json.load(f)
    out_prov = os.path.join(etl_dir, "provings-registry.json.gz")
    with gzip.open(out_prov, "wb", compresslevel=6) as f:
        f.write(
            json.dumps(
                {
                    "source": "Provings.info Open Substance & Proving Index + AHP 1883",
                    "ahpTitleCount": len(normalizer.ahp_titles),
                    "provingsIndexedCount": prov_idx.get("totalIndexed", 0),
                    "substances": prov_idx.get("substances", []),
                },
                ensure_ascii=False,
            ).encode("utf-8")
        )

    return {
        "counts": {
            "kentInput": c_kent,
            "boerickeInput": c_boericke,
            "bogerSynopticInput": c_boger,
            "allenInput": c_allen,
            "bbcrParsed": len(bbcr_rows),
            "robertsParsed": len(roberts_rows),
            "unifiedChapters": len(unified_chapters),
            "unifiedRubrics": len(norm_rubrics),
            "unifiedMappings": len(norm_mappings),
            "gradeVariancesLogged": grade_variances,
        },
        "norm_rubrics": norm_rubrics,
        "norm_mappings": norm_mappings,
    }
