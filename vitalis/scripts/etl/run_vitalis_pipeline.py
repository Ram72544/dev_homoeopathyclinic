"""
Master Runner for Vitalis 4-Pillar Open-Data ETL Pipeline.

Executes:
  1. Pillar 1B & 2: normalize_remedies.py -> canonical medicines + remedy_aliases + AHP/provings metadata
  2. Pillar 3: enrich_taxonomy.py -> APG IV botanical, zoological, & IUPAC Periodic Table metadata
  3. Pillar 1A & 4: merge_repertories.py + generate_synonyms.py -> unified-rep.json.gz + clinical-synonyms.json.gz
  4. Strict pre-output deduplication & FK integrity audit
  5. Writes upgraded vitalis-normalized.json.gz & vitalis-golden-sample.json
"""
from __future__ import annotations

import gzip
import json
import os
import time
from typing import Any, Dict, List

from .enrich_taxonomy import enrich_medicines_taxonomy
from .generate_synonyms import write_runtime_synonyms
from .merge_repertories import merge_all_repertories
from .normalize_remedies import RemedyNormalizer


def run_dedup_and_fk_audit(
    medicines: List[Dict[str, Any]],
    aliases: List[Dict[str, Any]],
    rubrics: List[Dict[str, Any]],
    mappings: List[Dict[str, Any]],
) -> None:
    rem_pks = {m["remedy_id"] for m in medicines}
    rem_abbrevs = {m["standard_abbreviation"].lower() for m in medicines}
    rem_latins = {m["latin_name"].lower() for m in medicines}
    assert len(rem_pks) == len(medicines), "Duplicate remedy_id detected"
    assert len(rem_abbrevs) == len(medicines), "Duplicate standard_abbreviation detected"
    assert len(rem_latins) == len(medicines), "Duplicate latin_name detected"

    alias_strs = {a["alias_abbreviation"].lower() for a in aliases}
    assert len(alias_strs) == len(aliases), "Duplicate alias_abbreviation detected"
    for a in aliases:
        assert a["remedy_id"] in rem_pks, f"Dangling FK in alias {a}"

    rub_pks = {r["rubric_id"] for r in rubrics}
    rub_paths = {r["full_path"].lower() for r in rubrics}
    assert len(rub_pks) == len(rubrics), "Duplicate rubric_id detected"
    assert len(rub_paths) == len(rubrics), "Duplicate rubric full_path detected"

    map_pks = set()
    pair_keys = set()
    for m in mappings:
        assert m["mapping_id"] not in map_pks, f"Duplicate mapping_id {m['mapping_id']}"
        map_pks.add(m["mapping_id"])
        pair = (m["rubric_id"], m["remedy_id"])
        assert pair not in pair_keys, f"Duplicate composite (rubric_id, remedy_id) {pair}"
        pair_keys.add(pair)
        assert m["rubric_id"] in rub_pks, f"Invalid rubric_id FK {m['rubric_id']}"
        assert m["remedy_id"] in rem_pks, f"Invalid remedy_id FK {m['remedy_id']}"
        assert 1 <= int(m["grade"]) <= 4, f"Out-of-range grade {m['grade']}"


def build_golden_sample(
    medicines: List[Dict[str, Any]],
    aliases: List[Dict[str, Any]],
    rubrics: List[Dict[str, Any]],
    mappings: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Produce a validated 5-medicine + 5-synonym-enriched-rubric golden sample payload."""
    # Select 5 canonical poly-kingdom examples (Plant, Mineral salt, Mineral acid, Animal Ophidia, Animal Insecta)
    target_abbrevs = ["Acon.", "Nat-m.", "Nit-ac.", "Lach.", "Apis"]
    med_by_abbrev = {m["standard_abbreviation"]: m for m in medicines}
    golden_meds = [med_by_abbrev[a] for a in target_abbrevs if a in med_by_abbrev]
    golden_rem_ids = {m["remedy_id"] for m in golden_meds}

    # Select 5 synonym-enriched rubrics across different chapters that match those remedies
    mappings_by_rubric: Dict[str, List[Dict[str, Any]]] = {}
    for mp in mappings:
        if mp["remedy_id"] in golden_rem_ids:
            mappings_by_rubric.setdefault(mp["rubric_id"], []).append(mp)

    chosen_rubrics: List[Dict[str, Any]] = []
    seen_chaps = set()
    for r in rubrics:
        if not r["search_synonyms"]:
            continue
        if r["chapter"] in seen_chaps:
            continue
        if len(mappings_by_rubric.get(r["rubric_id"], [])) >= 2:
            chosen_rubrics.append(r)
            seen_chaps.add(r["chapter"])
        if len(chosen_rubrics) >= 5:
            break

    chosen_rub_ids = {r["rubric_id"] for r in chosen_rubrics}
    golden_mappings = [
        mp
        for mp in mappings
        if mp["rubric_id"] in chosen_rub_ids and mp["remedy_id"] in golden_rem_ids
    ]
    golden_aliases = [a for a in aliases if a["remedy_id"] in golden_rem_ids][:25]

    return {
        "schema_version": "2.0",
        "description": "Vitalis Golden Sample Payload: 5 enriched medicines (Plant, Mineral Salt/Acid, Animal) x 5 merged synonym-enriched rubrics",
        "medicines": golden_meds,
        "remedy_aliases": golden_aliases,
        "rubrics": chosen_rubrics,
        "rubric_remedy_mappings": golden_mappings,
    }


def main() -> None:
    t0 = time.time()
    work_dir = os.getcwd()
    runtime_dir = os.path.join(work_dir, "vitalis/data/runtime")
    etl_dir = os.path.join(work_dir, "vitalis/data/etl")

    print("Stage 1: Normalizing canonical remedies & alias resolution...")
    normalizer = RemedyNormalizer(work_dir)
    aliases = normalizer.export_aliases_table()
    print(f" -> {len(normalizer.medicines)} medicines, {len(aliases)} aliases")

    print("Stage 2: Enriching APG IV botanical, zoological & IUPAC periodic table taxonomy...")
    tax_stats = enrich_medicines_taxonomy(work_dir, normalizer.medicines)
    print(f" -> {tax_stats}")

    print("Stage 3: Merging classical repertories (Kent + Boericke G2 + Boger + BBCR G4 + Roberts + Allen)...")
    merged = merge_all_repertories(work_dir, normalizer)
    print(f" -> {merged['counts']}")

    print("Stage 4: Generating Pillar 4 clinical synonym & semantic search index...")
    syn_count = write_runtime_synonyms(os.path.join(runtime_dir, "clinical-synonyms.json.gz"))
    print(f" -> {syn_count} clinical synonym expansions written")

    print("Stage 5: Running strict uniqueness & FK integrity audit...")
    rubrics = merged["norm_rubrics"]
    mappings = merged["norm_mappings"]
    run_dedup_and_fk_audit(normalizer.medicines, aliases, rubrics, mappings)
    print(" -> AUDIT PASSED: 0 duplicate keys, 0 dangling FKs")

    golden = build_golden_sample(normalizer.medicines, aliases, rubrics, mappings)
    golden_path = os.path.join(etl_dir, "vitalis-golden-sample.json")
    with open(golden_path, "w", encoding="utf-8") as f:
        json.dump(golden, f, indent=2, ensure_ascii=False)

    norm_payload = {
        "schema_version": "2.0",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "stats": {
            "medicines": len(normalizer.medicines),
            "remedy_aliases": len(aliases),
            "rubrics": len(rubrics),
            "rubric_remedy_mappings": len(mappings),
            "merge_counts": merged["counts"],
            "taxonomy": tax_stats,
        },
        "medicines": normalizer.medicines,
        "remedy_aliases": aliases,
        "rubrics": rubrics,
        "rubric_remedy_mappings": mappings,
    }
    norm_gz = os.path.join(etl_dir, "vitalis-normalized.json.gz")
    with gzip.open(norm_gz, "wb", compresslevel=6) as f:
        f.write(json.dumps(norm_payload, ensure_ascii=False).encode("utf-8"))

    print(
        f"ETL PIPELINE COMPLETE in {time.time() - t0:.1f}s -> "
        f"{norm_gz} ({os.path.getsize(norm_gz)/1024/1024:.2f} MB)"
    )


if __name__ == "__main__":
    main()
