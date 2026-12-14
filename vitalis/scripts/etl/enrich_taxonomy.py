"""
Pillar 3: Scientific Taxonomic, APG IV Botanical, Zoological & Periodic Table Enrichment.

Enriches canonical medicines with factual scientific classification metadata:
- kingdom_source (Plant | Mineral | Animal | Nosode | Sarcode | Fungi | Imponderabilia)
- subkingdom (e.g. Angiosperms, Ophidia, Arachnida, Acids, Salts, Elements, Lanthanides)
- botanical_family_apg4 (standard APG IV mapping, e.g. Compositae -> Asteraceae)
- zoological_family (e.g. Viperidae, Elapidae, Sepiidae, Apidae, Theridiidae)
- periodic_metadata { series_row (1..7), group_column (1..18), element_symbols, chemical_class }
"""
from __future__ import annotations

import gzip
import json
import os
from typing import Any, Dict, List, Optional, Tuple

# Normalize 19th-century homeopathic Natural Order names -> modern APG IV families
LEGACY_TO_APG4: Dict[str, str] = {
    "compositae": "Asteraceae",
    "cruciferae": "Brassicaceae",
    "umbelliferae": "Apiaceae",
    "labiatae": "Lamiaceae",
    "leguminosae": "Fabaceae",
    "papilionaceae": "Fabaceae",
    "gramineae": "Poaceae",
    "guttiferae": "Hypericaceae",
    "cupuliferae": "Fagaceae",
    "coniferae": "Pinaceae / Cupressaceae",
    "lilliaceae": "Liliaceae",
    "scrophulariaceae": "Plantaginaceae / Scrophulariaceae",
    "ranunculaceae": "Ranunculaceae",
    "solanaceae": "Solanaceae",
    "loganiaceae": "Loganiaceae",
    "rubiaceae": "Rubiaceae",
    "apocynaceae": "Apocynaceae",
    "euphorbiaceae": "Euphorbiaceae",
    "anacardiaceae": "Anacardiaceae",
    "papaveraceae": "Papaveraceae",
    "berberidaceae": "Berberidaceae",
    "rutaceae": "Rutaceae",
    "ericaceae": "Ericaceae",
    "rosaceae": "Rosaceae",
    "melanthiaceae": "Melanthiaceae",
    "cucurbitaceae": "Cucurbitaceae",
    "araceae": "Araceae",
    "polygonaceae": "Polygonaceae",
}

# Factual IUPAC Periodic Table positions (series_row 1..7, group_column 1..18, symbol)
ELEMENT_PERIODIC_POS: Dict[str, Tuple[int, int, str]] = {
    "hydrogen": (1, 1, "H"),
    "lithium": (2, 1, "Li"),
    "beryllium": (2, 2, "Be"),
    "boron": (2, 13, "B"),
    "borax": (2, 13, "B"),
    "boricum": (2, 13, "B"),
    "carbo": (2, 14, "C"),
    "graphites": (2, 14, "C"),
    "diamond": (2, 14, "C"),
    "nitri": (2, 15, "N"),
    "nitricum": (2, 15, "N"),
    "nitric": (2, 15, "N"),
    "oxygen": (2, 16, "O"),
    "fluoricum": (2, 17, "F"),
    "fluoric": (2, 17, "F"),
    "fluoratum": (2, 17, "F"),
    "natrum": (3, 1, "Na"),
    "natrium": (3, 1, "Na"),
    "magnesia": (3, 2, "Mg"),
    "magnesium": (3, 2, "Mg"),
    "alumina": (3, 13, "Al"),
    "alumen": (3, 13, "Al"),
    "silicea": (3, 14, "Si"),
    "silic": (3, 14, "Si"),
    "phosphorus": (3, 15, "P"),
    "phosphoric": (3, 15, "P"),
    "phosphorica": (3, 15, "P"),
    "phosphoricum": (3, 15, "P"),
    "sulphur": (3, 16, "S"),
    "sulphuricum": (3, 16, "S"),
    "sulphurica": (3, 16, "S"),
    "muriatic": (3, 17, "Cl"),
    "muriaticum": (3, 17, "Cl"),
    "kali": (4, 1, "K"),
    "kalium": (4, 1, "K"),
    "calcarea": (4, 2, "Ca"),
    "calcium": (4, 2, "Ca"),
    "titanium": (4, 4, "Ti"),
    "vanadium": (4, 5, "V"),
    "chromium": (4, 6, "Cr"),
    "manganum": (4, 7, "Mn"),
    "ferrum": (4, 8, "Fe"),
    "cobaltum": (4, 9, "Co"),
    "niccolum": (4, 10, "Ni"),
    "cuprum": (4, 11, "Cu"),
    "zincum": (4, 12, "Zn"),
    "gallium": (4, 13, "Ga"),
    "germanium": (4, 14, "Ge"),
    "arsenicum": (4, 15, "As"),
    "selenium": (4, 16, "Se"),
    "bromium": (4, 17, "Br"),
    "bromatum": (4, 17, "Br"),
    "strontium": (5, 2, "Sr"),
    "strontiana": (5, 2, "Sr"),
    "palladium": (5, 10, "Pd"),
    "argentum": (5, 11, "Ag"),
    "cadmium": (5, 12, "Cd"),
    "indium": (5, 13, "In"),
    "stannum": (5, 14, "Sn"),
    "antimonium": (5, 15, "Sb"),
    "tellurium": (5, 16, "Te"),
    "iodum": (5, 17, "I"),
    "iodium": (5, 17, "I"),
    "iodatum": (5, 17, "I"),
    "caesium": (6, 1, "Cs"),
    "baryta": (6, 2, "Ba"),
    "barium": (6, 2, "Ba"),
    "lanthanum": (6, 3, "La"),
    "cerium": (6, 3, "Ce"),
    "osmium": (6, 8, "Os"),
    "iridium": (6, 9, "Ir"),
    "platinum": (6, 10, "Pt"),
    "platina": (6, 10, "Pt"),
    "aurum": (6, 11, "Au"),
    "mercurius": (6, 12, "Hg"),
    "thallium": (6, 13, "Tl"),
    "plumbum": (6, 14, "Pb"),
    "bismuthum": (6, 15, "Bi"),
    "radium": (7, 2, "Ra"),
    "thorium": (7, 3, "Th"),
    "uranium": (7, 3, "U"),
}

ANION_SYMBOLS: Dict[str, str] = {
    "carbonic": "C",
    "muriatic": "Cl",
    "phosphor": "P",
    "sulphur": "S",
    "nitric": "N",
    "iodat": "I",
    "bromat": "Br",
    "fluorat": "F",
    "arsenic": "As",
    "silic": "Si",
    "oxalic": "C",
}

ZOO_FAMILIES: List[Tuple[str, str, str]] = [
    ("lachesis|crotalus|bothrops|vipera", "Ophidia (Snakes)", "Viperidae"),
    ("naja|elaps|bungarus", "Ophidia (Snakes)", "Elapidae"),
    ("tarentula|mygale|theridion|aranea|latrodectus", "Arachnida (Spiders)", "Araneae / Theridiidae"),
    ("apis", "Insecta (Hymenoptera)", "Apidae"),
    ("cantharis|blatta|coccus|formica|cimex", "Insecta", "Meloidae / Insecta"),
    ("sepia|murex", "Mollusca", "Sepiidae / Muricidae"),
    ("lac |lachesis|castoreum|moschus|ambra", "Mammalia", "Mammalia"),
    ("bufo", "Amphibia", "Bufonidae"),
    ("asterias", "Echinodermata", "Asteriidae"),
    ("spongia|badiaga", "Porifera", "Spongiidae"),
]


def normalize_apg4(raw_family: Optional[str]) -> Optional[str]:
    if not raw_family:
        return None
    low = raw_family.lower()
    for legacy, apg4 in LEGACY_TO_APG4.items():
        if legacy in low:
            return apg4
    clean = raw_family.split("(")[0].strip()
    return clean if clean else None


def derive_periodic_metadata(latin_name: str, kingdom: Optional[str]) -> Optional[Dict[str, Any]]:
    if kingdom != "Mineral":
        return None
    low = latin_name.lower()
    words = [w.strip(".,()") for w in low.split() if len(w) >= 3]

    primary_pos: Optional[Tuple[int, int, str]] = None
    symbols: List[str] = []

    for w in words:
        for key, pos in ELEMENT_PERIODIC_POS.items():
            if w.startswith(key) or key == w:
                if primary_pos is None:
                    primary_pos = pos
                if pos[2] not in symbols:
                    symbols.append(pos[2])
                break

    for root, sym in ANION_SYMBOLS.items():
        if root in low and sym not in symbols:
            symbols.append(sym)

    if primary_pos is None and not symbols:
        return None

    chemical_class = "Element"
    if "acidum" in low or " acid" in low:
        chemical_class = "Acid"
    elif len(symbols) >= 2:
        chemical_class = "Salt"
    elif primary_pos and primary_pos[1] in (1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12):
        chemical_class = "Cation / Metal"
    elif primary_pos and primary_pos[1] >= 15:
        chemical_class = "Anion / Non-Metal"

    return {
        "series_row": primary_pos[0] if primary_pos else None,
        "group_column": primary_pos[1] if primary_pos else None,
        "element_symbols": symbols,
        "chemical_class": chemical_class,
    }


def enrich_medicines_taxonomy(work_dir: str, medicines: List[Dict[str, Any]]) -> Dict[str, Any]:
    tax_path = os.path.join(work_dir, "vitalis/data/runtime/remedy-taxonomy.json.gz")
    with gzip.open(tax_path, "rb") as f:
        tax_data = json.loads(f.read().decode("utf-8"))
    entries: Dict[str, Any] = tax_data.get("entries", {})

    import re
    enriched_count = 0
    periodic_count = 0

    for med in medicines:
        key = str(med["internal_id"])
        existing = entries.get(key, {})
        kingdom = existing.get("kingdom")
        raw_fam = existing.get("family")
        thermal = existing.get("thermal") or "Unknown"
        miasms = existing.get("miasms") or []

        subkingdom: Optional[str] = None
        apg4: Optional[str] = None
        zoo_fam: Optional[str] = None
        periodic_meta: Optional[Dict[str, Any]] = None

        low_name = med["latin_name"].lower()

        if kingdom == "Plant":
            apg4 = normalize_apg4(raw_fam)
            subkingdom = "Gymnosperms" if "conifer" in str(raw_fam or "").lower() or "pinaceae" in str(apg4 or "").lower() else "Angiosperms"
        elif kingdom == "Fungi":
            subkingdom = "Fungi"
        elif kingdom == "Nosode":
            subkingdom = "Nosodes & Bowel Nosodes"
        elif kingdom == "Sarcode":
            subkingdom = "Sarcodes & Organotherapy"
        elif kingdom == "Imponderabilia":
            subkingdom = "Imponderabilia & Energy"
        elif kingdom == "Animal":
            zoo_fam = raw_fam
            subkingdom = "Animalia"
            for pat, sk, zf in ZOO_FAMILIES:
                if re.search(pat, low_name):
                    subkingdom = sk
                    zoo_fam = zf
                    break
        elif kingdom == "Mineral":
            periodic_meta = derive_periodic_metadata(med["latin_name"], kingdom)
            if periodic_meta:
                periodic_count += 1
                row = periodic_meta.get("series_row")
                if periodic_meta.get("chemical_class") == "Acid":
                    subkingdom = "Acids"
                elif row == 6 and periodic_meta.get("group_column") == 3:
                    subkingdom = "Lanthanides"
                elif row in (4, 5, 6) and periodic_meta.get("group_column") and 3 <= periodic_meta["group_column"] <= 12:
                    subkingdom = "Transition Metals & Heavy Metals"
                elif periodic_meta.get("chemical_class") == "Salt":
                    subkingdom = "Salts"
                else:
                    subkingdom = f"Series {row}" if row else "Minerals"
            else:
                subkingdom = "Minerals & Salts"

        if kingdom:
            enriched_count += 1

        med["kingdom_source"] = kingdom
        med["subkingdom"] = subkingdom
        med["botanical_family_apg4"] = apg4
        med["zoological_family"] = zoo_fam
        med["periodic_metadata"] = periodic_meta
        med["thermal_modality"] = thermal if thermal in ("Chilly", "Hot", "Ambithermal") else "Unknown"
        med["miasms"] = miasms

        # Persist enriched fields back onto runtime taxonomy file
        if key in entries or kingdom:
            entries[key] = {
                "kingdom": kingdom,
                "subkingdom": subkingdom,
                "family": apg4 or raw_fam or zoo_fam,
                "botanicalFamilyApg4": apg4,
                "zoologicalFamily": zoo_fam,
                "periodicMetadata": periodic_meta,
                "source": existing.get("source") or "Vitalis Pillar 3 Taxonomy",
                "thermal": existing.get("thermal"),
                "miasms": miasms,
            }

    tax_data["entries"] = entries
    tax_data["source"] = "Vitalis Pillar 3 Scientific Taxonomy (APG IV Botanical + Zoological + IUPAC Periodic Table)"
    with gzip.open(tax_path, "wb", compresslevel=6) as f:
        f.write(json.dumps(tax_data, ensure_ascii=False).encode("utf-8"))

    return {
        "enriched": enriched_count,
        "periodic_enriched": periodic_count,
        "taxonomy_entries": len(entries),
    }
