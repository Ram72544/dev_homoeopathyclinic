"""
Pillar 1B & Pillar 2: Canonical Remedy Normalization & Alias Resolution for Vitalis.

Loads canonical OOREP Publicum remedies, Boericke Materia Medica common names,
drsamonline remedy_master.csv / remedy_aliases.csv, Homeoint Boger/BBCR abbreviations,
AHP (1883) Pharmacopoeia treatise sections, and Provings.info substance index.
"""
from __future__ import annotations

import csv
import gzip
import html
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple


# High-precision historical & author-specific abbreviation overrides -> canonical OOREP abbrev
MANUAL_ABBREV_ALIASES: Dict[str, str] = {
    "aco": "Acon.",
    "acon": "Acon.",
    "abro": "Abrot.",
    "aesc": "Aesc.",
    "aeth": "Aeth.",
    "al": "All-c.",
    "alm": "Alum.",
    "ambr": "Ambr.",
    "am-c": "Am-c.",
    "am-m": "Am-m.",
    "aml-n": "Amyl-ns.",
    "ant-c": "Ant-c.",
    "ant-t": "Ant-t.",
    "arg-m": "Arg.",
    "arg": "Arg.",
    "arg-n": "Arg-n.",
    "arn": "Arn.",
    "ars": "Ars.",
    "asaf": "Asaf.",
    "aur": "Aur.",
    "bar-c": "Bar-c.",
    "bell": "Bell.",
    "bor": "Bor.",
    "borx": "Bor.",
    "bov": "Bov.",
    "bro": "Brom.",
    "bry": "Bry.",
    "calc-c": "Calc.",
    "calc-ost": "Calc.",
    "can-i": "Cann-i.",
    "can-ind": "Cann-i.",
    "can-s": "Cann-s.",
    "carb-a": "Carb-an.",
    "carb-v": "Carb-v.",
    "chi": "Chin.",
    "chin": "Chin.",
    "cimic": "Cimic.",
    "act-r": "Cimic.",
    "coc-c": "Coc-c.",
    "cup": "Cupr.",
    "cupr": "Cupr.",
    "cyc": "Cycl.",
    "eup-p": "Eup-per.",
    "eupho": "Euph.",
    "euphr": "Euphr.",
    "ferr": "Ferr.",
    "glo": "Glon.",
    "grap": "Graph.",
    "guai": "Guai.",
    "gua": "Guai.",
    "hell": "Hell.",
    "helleb": "Hell.",
    "hyo": "Hyos.",
    "hyos": "Hyos.",
    "iod": "Iod.",
    "ip": "Ip.",
    "k-bi": "Kali-bi.",
    "k-c": "Kali-c.",
    "kali-bi": "Kali-bi.",
    "kali-c": "Kali-c.",
    "kali-n": "Kali-n.",
    "nitrum": "Kali-n.",
    "kre": "Kreos.",
    "kreo": "Kreos.",
    "lach": "Lach.",
    "lil-t": "Lil-t.",
    "lyc": "Lyc.",
    "mag-c": "Mag-c.",
    "mag-m": "Mag-m.",
    "mag-p": "Mag-p.",
    "merc": "Merc.",
    "mur-ac": "Mur-ac.",
    "nat-a": "Nat-ar.",
    "nat-c": "Nat-c.",
    "nat-m": "Nat-m.",
    "nat-p": "Nat-p.",
    "nat-s": "Nat-s.",
    "nit-ac": "Nit-ac.",
    "nux-m": "Nux-m.",
    "nux-v": "Nux-v.",
    "olnd": "Olnd.",
    "pho": "Phos.",
    "phos": "Phos.",
    "pho-ac": "Ph-ac.",
    "phos-ac": "Ph-ac.",
    "pic-ac": "Pic-ac.",
    "picr-ac": "Pic-ac.",
    "plb": "Plb.",
    "pod": "Podo.",
    "pul": "Puls.",
    "puls": "Puls.",
    "ran-b": "Ran-b.",
    "rhus-t": "Rhus-t.",
    "rhus": "Rhus-t.",
    "saba": "Sabad.",
    "sabi": "Sabin.",
    "scil": "Squil.",
    "sq": "Squil.",
    "sil": "Sil.",
    "spo": "Spong.",
    "spong": "Spong.",
    "stan": "Stann.",
    "stront": "Stront-c.",
    "stry": "Strych.",
    "sul": "Sulph.",
    "sulf": "Sulph.",
    "sulph": "Sulph.",
    "sul-ac": "Sul-ac.",
    "tar-h": "Tarent.",
    "thu": "Thuj.",
    "thuj": "Thuj.",
    "val": "Valer.",
    "ver-a": "Verat.",
    "verat": "Verat.",
    "ver-v": "Verat-v.",
    "zin": "Zinc.",
    "zinc": "Zinc.",
    # Kent Repertory front-matter abbreviation aliases:
    "ant-a": "Ant-ar.",
    "ant-chl": "Ant-m.",
    "ant-ox": "Ant-o.",
    "alst": "Alst-c.",
    "alum-m": "Alum-met.",
    "arg-mur": "Arg-m.",
    "arg-c": "Arg-cy.",
    "amyg": "Amyg-am.",
    "arundd": "Arund-d.",
    "cadm": "Cadm-s.",
    "aur-a": "Aur-ar.",
    "calc-ac": "Calc-acet.",
    "bals": "Bals-p.",
    "bar-ac": "Bar-acet.",
    "calt": "Calth.",
    "carb-h": "Carbn-h.",
    "blat": "Blatta-a.",
    "carb-o": "Carbn-o.",
    "carb-s": "Carbn-s.",
    "cardb": "Card-b.",
    "cardm": "Card-m.",
    "both": "Both-l.",
    "cast-v": "Casta-v.",
    "cet": "Cetr.",
    "chen-an": "Chen-a.",
    "chr-ox": "Chr-o.",
    "cinch-b": "Chin-b.",
    "cocain-m": "Cocain.",
    "cocc-s": "Cocci-s.",
    "cond": "Cund.",
    "conv-d": "Convo-d.",
    "chin-a": "Chin-ar.",
    "crot-t": "Croto-t.",
    "cupr-ac": "Cupr-acet.",
    "frag-v": "Frag.",
    "gland": "Hippoz.",
    "guar": "Paull-s.",
    "helod": "Helo.",
    "ill": "Anis.",
    "ing": "Ingluv.",
    "ir-fl": "Iris-fl.",
    "ir-g": "Iris-g.",
    "iridium": "Irid.",
    "juni": "Juni-v.",
    "kali-a": "Kali-acet.",
    "kali-fer": "Kali-fcy.",
    "lact-ac": "Lac-ac.",
    "lappa-a": "Lappa",
    "lappa-m": "Lappa",
    "mag-arct": "M-arct.",
    "mag-aust": "M-aust.",
    "mag-p-a": "M-art.",
    "ment": "Menth.",
    "merc-ac": "Merc-acet.",
    "merc-p-r": "Merc-pr-r.",
    "merc-sul": "Merc-s.",
    "myrt": "Myrt-c.",
    "naph": "Naphtin.",
    "nat-ac": "Nat-acet.",
    "nat-h": "Nat-hchls.",
    "nux-j": "Jug-r.",
    "paull": "Paull-p.",
    "phase": "Phaseol.",
    "polyg-h": "Polyg.",
    "pop-t": "Pop.",
    "poth": "Ictod.",
    "prun-s": "Prun.",
    "rad": "Rad-br.",
    "sacc": "Sac-alb.",
    "sal-n": "Salx-n.",
    "sang-n": "Sanguin-n.",
    "sol-o": "Sol-ol.",
    "tann": "Tan-ac.",
    "uran": "Uran-n.",
    "zinc-ac": "Zinc-acet.",
}


def norm_key(raw: str) -> str:
    txt = html.unescape(str(raw or ""))
    txt = txt.replace("Æ", "Ae").replace("æ", "ae").replace("Œ", "Oe").replace("œ", "oe")
    txt = txt.lower()
    txt = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", txt)
    txt = txt.replace("sulfur", "sulphur").replace("natrium", "natrum").replace("kalium", "kali")
    txt = txt.replace("magnesium", "magnesia").replace("aluminum", "alumina").replace("thuya", "thuja")
    txt = re.sub(r"[^a-z0-9]+", " ", txt).strip()
    return txt


def clean_alt_list(raw_alt: str) -> List[str]:
    t = str(raw_alt or "").strip()
    if t.startswith("{") and t.endswith("}"):
        items = [p.strip().strip('"') for p in t[1:-1].split(",")]
        return list(dict.fromkeys(x for x in items if x))
    return [t] if t else []


def make_remedy_pk(internal_id: int, abbrev: str) -> str:
    slug = re.sub(r"[^A-Z0-9]+", "_", abbrev.upper()).strip("_")
    return f"REM_{internal_id}_{slug}"


class RemedyNormalizer:
    """Deterministic cross-repertory remedy resolver & alias registry."""

    def __init__(self, work_dir: str, pd_p2_dir: str = "/tmp/vitalis-pd-sources/p2") -> None:
        self.work_dir = work_dir
        self.pd_p2_dir = pd_p2_dir

        rep_path = os.path.join(work_dir, "vitalis/data/etl/repertory-publicum.json.gz")
        mm_path = os.path.join(work_dir, "vitalis/data/runtime/boericke-mm.json.gz")
        with gzip.open(rep_path, "rb") as f:
            rep = json.loads(f.read().decode("utf-8"))
        with gzip.open(mm_path, "rb") as f:
            mm = json.loads(f.read().decode("utf-8"))

        self.mm_by_id: Dict[int, Any] = {c["remedyId"]: c for c in mm.get("chapters", []) if c.get("remedyId", 0) > 0}
        self.ahp_titles = self._load_ahp_titles()
        self.fda_titles = self._load_fda_titles()
        self.provings_index = self._load_provings_index()

        self.medicines: List[Dict[str, Any]] = []
        self.by_pk: Dict[str, Dict[str, Any]] = {}
        self.by_internal_id: Dict[int, Dict[str, Any]] = {}
        self._abbrev_map: Dict[str, Dict[str, Any]] = {}
        self._norm_map: Dict[str, Dict[str, Any]] = {}
        self.aliases: Dict[str, Tuple[str, str]] = {}  # lower alias -> (remedy_id, source_convention)

        seen_pk = set()
        seen_abbrev = set()
        seen_latin = set()

        for r in rep.get("remedies", []):
            iid = int(r["id"])
            abbrev = str(r["abbrev"]).strip()
            latin = str(r["name"]).strip()
            pk = make_remedy_pk(iid, abbrev)
            if pk in seen_pk or abbrev.lower() in seen_abbrev or latin.lower() in seen_latin:
                raise ValueError(f"Duplicate canonical medicine encountered: {pk} / {abbrev} / {latin}")
            seen_pk.add(pk)
            seen_abbrev.add(abbrev.lower())
            seen_latin.add(latin.lower())

            commons = clean_alt_list(r.get("alt", ""))
            verified_sources = ["Repertorium Publicum (OOREP Kent, GPL v3)"]
            mm_ch = self.mm_by_id.get(iid)
            if mm_ch:
                verified_sources.append("Boericke Materia Medica (9th Ed., Unified)")
                intro = mm_ch.get("sections", [{}])[0].get("content", "")
                m_sub = re.match(r"^([A-Z][a-zA-Z\s,'\-]{2,45}?)(?=\s*[(.(;])", intro)
                if m_sub:
                    cand = m_sub.group(1).strip().rstrip(".,;:-")
                    bad_end = re.search(r"\b(of|or|the|and|a|an|from|in)$", cand, re.I)
                    if (
                        len(cand) >= 4
                        and not bad_end
                        and cand.lower() not in latin.lower()
                        and cand not in commons
                    ):
                        commons.append(cand)

            nk_latin = norm_key(latin)
            in_ahp = nk_latin in self.ahp_titles or any(norm_key(c) in self.ahp_titles for c in commons)
            in_fda = nk_latin in self.fda_titles or any(norm_key(c) in self.fda_titles for c in commons)
            pharm_parts = []
            if in_fda:
                pharm_parts.append("FDA NDC Listed Homeopathic")
            if in_ahp:
                pharm_parts.append("AHP 1883")
            pharm_status = " / ".join(pharm_parts) if pharm_parts else "Classical OOREP / MM"
            if in_fda:
                verified_sources.append("openFDA Homeopathic NDC Registry")

            prov_entry = self.provings_index.get(nk_latin)
            if prov_entry:
                verified_sources.append(f"Provings.info Index ({prov_entry['abbrev']})")

            rec: Dict[str, Any] = {
                "remedy_id": pk,
                "internal_id": iid,
                "standard_abbreviation": abbrev,
                "latin_name": latin,
                "common_names": commons,
                "kingdom_source": None,
                "subkingdom": None,
                "botanical_family_apg4": None,
                "zoological_family": None,
                "periodic_metadata": None,
                "thermal_modality": "Unknown",
                "miasms": [],
                "pharmacopoeia_status": pharm_status,
                "verified_sources": verified_sources,
            }
            self.medicines.append(rec)
            self.by_pk[pk] = rec
            self.by_internal_id[iid] = rec

            self._register_key(abbrev, rec, "OOREP Canonical")
            self._register_key(latin, rec, "OOREP Latin")
            for c in commons:
                self._register_key(c, rec, "Common Synonym")

        # Register manual & external CSV/HTML aliases
        self._load_manual_and_external_aliases()

    def _load_ahp_titles(self) -> set:
        p = os.path.join(self.pd_p2_dir, "drsamonline/american-homoeopathic-pharmacopoeia.json")
        if not os.path.exists(p):
            return set()
        with open(p, "r", encoding="utf-8") as f:
            data = json.load(f)
        return {norm_key(sec.get("title", "")) for sec in data.get("sections", []) if sec.get("title")}

    def _load_fda_titles(self) -> set:
        p = os.path.join(self.pd_p2_dir, "fda_homeopathic_unii.json")
        if not os.path.exists(p):
            return set()
        with open(p, "r", encoding="utf-8") as f:
            rows = json.load(f)
        out = set()
        for row in rows:
            raw = str(row.get("name", ""))
            cleaned = re.sub(
                r"\b(whole|root|leaf|leaves|bark|top|flowering top|seed|bulb|venom|dried|fresh|tincture)\b",
                "",
                raw,
                flags=re.I,
            )
            nk = norm_key(cleaned)
            if nk:
                out.add(nk)
            nk_full = norm_key(raw)
            if nk_full:
                out.add(nk_full)
        return out

    def _load_provings_index(self) -> Dict[str, Any]:
        p = os.path.join(self.pd_p2_dir, "provings_info/index.json")
        if not os.path.exists(p):
            return {}
        with open(p, "r", encoding="utf-8") as f:
            data = json.load(f)
        out = {}
        for sub in data.get("substances", []):
            nk = norm_key(sub.get("name", ""))
            if nk and nk not in out:
                out[nk] = sub
        return out

    def _register_key(self, raw_alias: str, rec: Dict[str, Any], source_conv: str) -> None:
        cleaned = str(raw_alias or "").strip()
        if not cleaned or len(cleaned) < 2:
            return
        lc = cleaned.lower()
        compact = re.sub(r"\s+", "-", lc)
        for cand in (lc, compact, lc.rstrip("."), compact.rstrip(".")):
            if cand and cand not in self._abbrev_map:
                self._abbrev_map[cand] = rec
        nk = norm_key(cleaned)
        if nk and nk not in self._norm_map:
            self._norm_map[nk] = rec
        # Track non-trivial abbreviation aliases in remedy_aliases table
        if "." in cleaned or len(cleaned) <= 22:
            if lc not in self.aliases and lc != rec["standard_abbreviation"].lower():
                self.aliases[lc] = (rec["remedy_id"], source_conv)

    def _load_manual_and_external_aliases(self) -> None:
        for alias, target_abbrev in MANUAL_ABBREV_ALIASES.items():
            target = self._abbrev_map.get(target_abbrev.lower())
            if target:
                self._register_key(alias, target, "Classical Alias")
                self._register_key(alias + ".", target, "Classical Alias")

        for fname, conv in [
            ("drsamonline/remedy_master.csv", "drsamonline Master"),
            ("drsamonline/remedy_aliases.csv", "drsamonline Alias"),
        ]:
            csv_path = os.path.join(self.pd_p2_dir, fname)
            if not os.path.exists(csv_path):
                continue
            with open(csv_path, "r", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    ab = (row.get("abbrev") or "").strip()
                    nm = (row.get("name") or "").strip()
                    target = self.resolve(nm) or self.resolve(ab)
                    if target and ab:
                        self._register_key(ab, target, conv)

    def resolve(self, raw_token: str) -> Optional[Dict[str, Any]]:
        if not raw_token:
            return None
        s = html.unescape(str(raw_token))
        s = s.replace("Æ", "Ae").replace("æ", "ae").replace("Œ", "Oe").replace("œ", "oe")
        s = re.sub(r"^[^a-zA-Z0-9]+|[^a-zA-Z0-9.]+$", "", s).strip()
        if len(s) < 2:
            return None

        lc = s.lower()
        compact = re.sub(r"\s+", "-", lc)
        for cand in (lc, compact, lc.rstrip("."), compact.rstrip(".")):
            if cand in self._abbrev_map:
                return self._abbrev_map[cand]

        nk = norm_key(s)
        if nk in self._norm_map:
            return self._norm_map[nk]
        parts = nk.split()
        if len(parts) >= 2 and f"{parts[0]} {parts[1]}" in self._norm_map:
            return self._norm_map[f"{parts[0]} {parts[1]}"]
        if len(parts) == 1 and len(parts[0]) >= 5 and parts[0] in self._norm_map:
            return self._norm_map[parts[0]]
        return None

    def export_aliases_table(self) -> List[Dict[str, str]]:
        rows: List[Dict[str, str]] = []
        seen_lower = set()
        for alias_lc, (rid, conv) in sorted(self.aliases.items()):
            if alias_lc in seen_lower:
                continue
            seen_lower.add(alias_lc)
            slug = re.sub(r"[^a-z0-9]+", "_", alias_lc).strip("_")[:60]
            rows.append(
                {
                    "alias_id": f"ALS_{len(rows)+1}_{slug}",
                    "alias_abbreviation": alias_lc,
                    "remedy_id": rid,
                    "source_convention": conv,
                }
            )
        return rows
