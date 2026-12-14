"""
Pillar 4: Clinical Synonym Mapping & Semantic Summary Generator for Vitalis.

Maps modern clinical, ICD-aligned, and patient-language terminology to 19th-century
classical Kentian / Boger / Boericke rubric phrasing and constructs compact semantic
summary strings ready for hybrid BM25 + pgvector (VECTOR 1536) retrieval.
"""
from __future__ import annotations

import gzip
import json
import os
import re
from typing import Dict, List, Tuple

# Curated bidirectional & clinical-to-Kentian synonym rules:
# (regex matching classical rubric full_path, list of modern clinical / ICD / lay terms)
CLINICAL_SYNONYM_RULES: List[Tuple[str, List[str]]] = [
    (r"^SLEEP\b.*SLEEPLESSNESS", ["insomnia", "difficulty sleeping", "cannot fall asleep", "wakefulness", "sleep disorder"]),
    (r"^SLEEP\b.*WAKING.*FREQUENT", ["fragmented sleep", "middle insomnia", "waking up repeatedly"]),
    (r"^SLEEP\b.*DREAMS.*NIGHTMARES?", ["nightmare", "night terrors", "bad dreams", "parasomnia"]),
    (r"^MIND\b.*FEAR.*SUDDEN", ["panic attack", "acute anxiety episode", "sudden terror", "panic disorder"]),
    (r"^MIND\b.*ANXIETY", ["generalized anxiety", "worry", "apprehension", "nervousness", "panic"]),
    (r"^MIND\b.*SADNESS|MIND\b.*DESPAIR", ["depression", "depressive mood", "melancholy", "low mood", "hopelessness"]),
    (r"^MIND\b.*SUICIDAL", ["suicidal ideation", "self-harm thoughts", "taedium vitae"]),
    (r"^MIND\b.*MEMORY.*WEAKNESS", ["amnesia", "forgetfulness", "brain fog", "cognitive decline"]),
    (r"^MIND\b.*RESTLESSNESS", ["agitation", "akathisia", "hyperactivity", "fidgetiness"]),
    (r"^MIND\b.*ANGER|MIND\b.*IRRITABILITY", ["short temper", "mood swings", "frustration", "agitation"]),
    (r"^VERTIGO\b", ["dizziness", "lightheadedness", "balance disorder", "labyrinthitis", "spinning sensation"]),
    (r"^HEAD\b.*PAIN.*THROBBING|HEAD\b.*PAIN.*PULSATING", ["throbbing migraine", "vascular headache", "pulsatile headache"]),
    (r"^HEAD\b.*PAIN.*FOREHEAD|HEAD\b.*PAIN.*TEMPLES", ["tension headache", "migraine", "frontal headache", "cephalalgia"]),
    (r"^HEAD\b.*PAIN\b", ["headache", "migraine", "cephalalgia", "head pain"]),
    (r"^EYE\b.*INFLAMMATION", ["conjunctivitis", "pink eye", "uveitis", "blepharitis", "red eye"]),
    (r"^VISION\b.*DIM|VISION\b.*BLURRED", ["blurred vision", "visual impairment", "scotoma", "asthenopia"]),
    (r"^EAR\b.*PAIN", ["earache", "otalgia", "otitis media", "ear infection"]),
    (r"^EAR\b.*NOISES", ["tinnitus", "ringing in ears", "buzzing in ears"]),
    (r"^NOSE\b.*CORYZA", ["rhinitis", "allergic rhinitis", "hay fever", "runny nose", "common cold", "nasal congestion"]),
    (r"^NOSE\b.*EPISTAXIS", ["nosebleed", "nasal hemorrhage", "bleeding nose"]),
    (r"^FACE\b.*PAIN", ["trigeminal neuralgia", "facial pain", "tic douloureux"]),
    (r"^TEETH\b.*PAIN", ["toothache", "odontalgia", "dental pain", "pulpitis"]),
    (r"^THROAT\b.*INFLAMMATION|THROAT\b.*PAIN", ["pharyngitis", "tonsillitis", "sore throat", "strep throat"]),
    (r"^STOMACH\b.*HEARTBURN", ["acid reflux", "GERD", "gastroesophageal reflux", "pyrosis", "acidity"]),
    (r"^STOMACH\b.*NAUSEA", ["queasiness", "morning sickness", "motion sickness", "emesis urge"]),
    (r"^STOMACH\b.*VOMITING", ["emesis", "throwing up", "regurgitation"]),
    (r"^STOMACH\b.*PAIN|STOMACH\b.*ERUCTATIONS", ["gastritis", "dyspepsia", "indigestion", "peptic ulcer", "belching", "bloating"]),
    (r"^ABDOMEN\b.*FLATULENCE|ABDOMEN\b.*DISTENSION", ["bloating", "abdominal gas", "irritable bowel", "IBS", "meteorism"]),
    (r"^ABDOMEN\b.*PAIN.*CRAMPING", ["intestinal colic", "abdominal cramps", "spasmodic abdominal pain"]),
    (r"^RECTUM\b.*DIARRHOEA|STOOL\b.*WATERY", ["diarrhea", "loose stools", "gastroenteritis", "dysentery"]),
    (r"^RECTUM\b.*CONSTIPATION", ["constipation", "hard stools", "dyschezia", "sluggish bowels"]),
    (r"^RECTUM\b.*HAEMORRHOIDS", ["hemorrhoids", "piles", "anal varices"]),
    (r"^BLADDER\b.*URINATION.*FREQUENT|URINARY\b", ["urinary frequency", "UTI", "urinary tract infection", "cystitis", "dysuria"]),
    (r"^KIDNEYS\b.*PAIN", ["renal colic", "kidney stones", "nephrolithiasis", "flank pain"]),
    (r"^GENITALIA FEMALE\b.*MENSES.*PAINFUL", ["dysmenorrhea", "menstrual cramps", "period pain"]),
    (r"^GENITALIA FEMALE\b.*MENSES.*PROFUSE", ["menorrhagia", "heavy menstrual bleeding"]),
    (r"^GENITALIA FEMALE\b.*LEUCORRHOEA", ["vaginal discharge", "vaginitis", "candidiasis"]),
    (r"^RESPIRATION\b.*ASTHMATIC|RESPIRATION\b.*DIFFICULT", ["asthma", "dyspnea", "shortness of breath", "wheezing", "bronchospasm"]),
    (r"^COUGH\b.*DRY", ["dry cough", "non-productive cough", "bronchial irritation"]),
    (r"^COUGH\b.*CROUPY|LARYNX", ["croup", "laryngitis", "hoarseness", "aphonia", "stridor"]),
    (r"^CHEST\b.*PALPITATION", ["heart palpitations", "tachycardia", "arrhythmia", "racing heart"]),
    (r"^CHEST\b.*INFLAMMATION.*LUNGS", ["pneumonia", "bronchitis", "pleurisy", "chest infection"]),
    (r"^BACK\b.*PAIN.*LUMBAR", ["lower back pain", "lumbago", "sciatica", "lumbar strain"]),
    (r"^EXTREMITIES\b.*PAIN.*SCIATIC", ["sciatica", "sciatic neuralgia", "radiating leg pain"]),
    (r"^EXTREMITIES\b.*PAIN.*JOINTS|EXTREMITIES\b.*ARTHRITIC", ["arthritis", "joint pain", "arthralgia", "rheumatism", "gout"]),
    (r"^EXTREMITIES\b.*SWELLING", ["peripheral edema", "joint swelling", "ankle swelling"]),
    (r"^SKIN\b.*ERUPTIONS.*ECZEMA|SKIN\b.*ERUPTIONS.*VESICULAR", ["eczema", "atopic dermatitis", "rash", "blisters"]),
    (r"^SKIN\b.*ERUPTIONS.*URTICARIA", ["hives", "urticaria", "allergic rash", "welts"]),
    (r"^SKIN\b.*ITCHING", ["pruritus", "skin itching", "itchy dermatitis"]),
    (r"^SKIN\b.*ULCERS", ["skin ulcer", "non-healing wound", "decubitus ulcer"]),
    (r"^FEVER\b", ["pyrexia", "high temperature", "febrile illness", "chills and fever"]),
    (r"^PERSPIRATION\b.*PROFUSE", ["hyperhidrosis", "excessive sweating", "night sweats"]),
    (r"^GENERALS\b.*COLD.*AGG", ["cold intolerance", "worse from cold air", "chilly constitution"]),
    (r"^GENERALS\b.*HEAT.*AGG", ["heat intolerance", "worse from warm room", "hot constitution"]),
    (r"^GENERALS\b.*FOOD.*MILK.*AGG", ["lactose intolerance", "dairy sensitivity"]),
    (r"^GENERALS\b.*WEAKNESS", ["fatigue", "malaise", "lethargy", "chronic exhaustion", "debility"]),
]

COMPILED_RULES: List[Tuple[re.Pattern[str], List[str]]] = [
    (re.compile(pat, re.IGNORECASE), syns) for pat, syns in CLINICAL_SYNONYM_RULES
]

# Modern clinical token -> classical repertory query expansion map (used by Vitalis runtime search)
RUNTIME_CLINICAL_SYNONYMS: Dict[str, List[str]] = {
    "insomnia": ["sleep, sleeplessness", "sleepless"],
    "sleepless": ["sleep, sleeplessness"],
    "panic": ["mind, fear, sudden", "anxiety, sudden"],
    "panic attack": ["mind, fear, sudden", "mind, anxiety"],
    "acid reflux": ["stomach, heartburn", "stomach, eructations, sour"],
    "gerd": ["stomach, heartburn", "eructations, acrid"],
    "pyrosis": ["stomach, heartburn"],
    "headache": ["head, pain", "headache"],
    "headaches": ["head, pain", "headache"],
    "migraine": ["head, pain, temples", "head, pain, hammering", "hemicrania"],
    "backache": ["back, pain", "backache"],
    "lumbago": ["back, pain, lumbar"],
    "sciatica": ["extremities, pain, sciatic", "sciatic"],
    "toothache": ["teeth, pain", "odontalgia", "toothache"],
    "earache": ["ear, pain", "otalgia", "earache"],
    "tinnitus": ["ear, noises", "ringing"],
    "stomachache": ["stomach, pain", "gastralgia"],
    "vertigo": ["vertigo", "dizziness"],
    "dizziness": ["vertigo", "dizzy"],
    "depression": ["mind, sadness", "despair", "melancholia"],
    "anxiety": ["mind, anxiety", "fear", "apprehension"],
    "asthma": ["respiration, asthmatic", "asthma"],
    "shortness of breath": ["respiration, difficult", "dyspnoea"],
    "dyspnea": ["respiration, difficult", "asthmatic"],
    "constipation": ["rectum, constipation", "constipation"],
    "diarrhea": ["rectum, diarrhoea", "stool, watery"],
    "diarrhoea": ["rectum, diarrhoea", "stool, watery"],
    "hemorrhoids": ["rectum, haemorrhoids", "piles"],
    "piles": ["rectum, haemorrhoids"],
    "eczema": ["skin, eruptions, eczema", "eczema"],
    "hives": ["skin, eruptions, urticaria", "urticaria"],
    "urticaria": ["skin, eruptions, urticaria"],
    "pruritus": ["skin, itching", "itching"],
    "uti": ["bladder, urination, dysuria", "urinary, cystitis"],
    "cystitis": ["bladder, inflammation", "urination, painful"],
    "arthritis": ["extremities, pain, joints", "rheumatism"],
    "gout": ["extremities, gout", "gouty"],
    "palpitations": ["chest, palpitation", "heart, palpitation"],
    "sore throat": ["throat, pain", "throat, inflammation"],
    "tonsillitis": ["throat, inflammation, tonsils", "tonsils"],
    "sinusitis": ["nose, catarrh", "frontal sinuses"],
    "hay fever": ["nose, coryza, annual", "hay asthma"],
    "rhinitis": ["nose, coryza", "catarrh"],
    "nosebleed": ["nose, epistaxis", "epistaxis"],
    "fatigue": ["generals, weakness", "languor", "prostration"],
    "edema": ["generals, dropsy", "extremities, swelling"],
    "jaundice": ["abdomen, liver", "skin, discoloration, yellow", "jaundice"],
    "dysmenorrhea": ["genitalia female, menses, painful", "dysmenorrhoea"],
    "menorrhagia": ["genitalia female, menses, copious", "menses, profuse"],
    "leucorrhea": ["genitalia female, leucorrhoea"],
    "nightmare": ["sleep, dreams, frightful", "night-terrors"],
    "neuralgia": ["generals, pain, neuralgic", "face, pain"],
    "fever": ["fever, heat", "chill"],
    "hypertension": ["arteriosclerosis", "blood pressure, high"],
    "hypotension": ["blood pressure, low", "generals, faintness"],
    "anemia": ["generals, anaemia", "chlorosis"],
    "nausea": ["stomach, nausea", "qualmishness"],
    "vomiting": ["stomach, vomiting", "retching"],
    "bloating": ["abdomen, flatulence", "distension"],
    "gay": ["happy", "cheerful", "mirth", "delirium, happy"],
    "melancholy": ["sadness", "despair", "depression"],
    "satyres": ["satyrs", "dancing satyrs and nodding mandarins"],
    "contradict": ["contradiction", "mind, contradiction"],
    "abruptly": ["abrupt", "speech, answers, abruptly"],
}


def generate_rubric_synonyms(chapter: str, full_path: str) -> Tuple[List[str], str]:
    """Return deduplicated modern clinical synonyms and a natural-language semantic summary."""
    syns: List[str] = []
    seen = set()
    target = full_path.upper()
    for pat, words in COMPILED_RULES:
        if pat.search(target):
            for w in words:
                lw = w.lower()
                if lw not in seen:
                    seen.add(lw)
                    syns.append(w)

    # Also synthesize readable semantic summary text for pgvector / BM25 indexing
    readable_path = " -> ".join(s.strip() for s in full_path.split(">") if s.strip())
    if syns:
        summary = f"Chapter {chapter.title()}: {readable_path}. Clinical equivalents: {', '.join(syns)}."
    else:
        summary = f"Chapter {chapter.title()}: {readable_path}."
    return syns, summary


def write_runtime_synonyms(out_path: str) -> int:
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    payload = {
        "source": "Vitalis Pillar 4 Clinical Synonym & ICD Bridge",
        "tokenSynonyms": RUNTIME_CLINICAL_SYNONYMS,
        "ruleCount": len(CLINICAL_SYNONYM_RULES),
    }
    with gzip.open(out_path, "wb", compresslevel=6) as f:
        f.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))
    return len(RUNTIME_CLINICAL_SYNONYMS)
