import type {
  ClinicalVisit,
  ExtraFreeformNotes,
  Gender,
  NoteRevision,
  PatientRecord,
} from "./patient-types";

const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeImageDataUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 6_000_000 &&
    SAFE_IMAGE_DATA_URL_RE.test(value.trim())
  );
}

function pickSafeUpdateFields(
  updateData: Partial<PatientRecord> & { visitNotes?: string }
): Partial<PatientRecord> {
  const safe: Partial<PatientRecord> = {};
  if (typeof updateData.fullName === "string") safe.fullName = updateData.fullName;
  if (updateData.age !== undefined) safe.age = updateData.age;
  if (typeof updateData.dob === "string") safe.dob = updateData.dob;
  if (updateData.gender === "Female" || updateData.gender === "Male" || updateData.gender === "Child") {
    safe.gender = updateData.gender as Gender;
  }
  if (typeof updateData.phone === "string") safe.phone = updateData.phone;
  if (typeof updateData.email === "string") safe.email = updateData.email;
  if (typeof updateData.address === "string") safe.address = updateData.address;
  if (typeof updateData.chiefComplaints === "string") safe.chiefComplaints = updateData.chiefComplaints;
  if (typeof updateData.pastMedicalHistory === "string") safe.pastMedicalHistory = updateData.pastMedicalHistory;
  if (typeof updateData.allergies === "string") safe.allergies = updateData.allergies;
  if (typeof updateData.visitDate === "string") safe.visitDate = updateData.visitDate;
  if (typeof updateData.diagnosis === "string") safe.diagnosis = updateData.diagnosis;
  if (typeof updateData.prescription === "string") safe.prescription = updateData.prescription;
  if (typeof updateData.nextFollowUpDate === "string") safe.nextFollowUpDate = updateData.nextFollowUpDate;
  if (updateData.extraFreeformNotes && typeof updateData.extraFreeformNotes === "object") {
    safe.extraFreeformNotes = updateData.extraFreeformNotes as ExtraFreeformNotes;
  }
  return safe;
}

function cleanNoteRevision(rev: NoteRevision): NoteRevision {
  const out: NoteRevision = {
    revisionId: rev.revisionId,
    savedAt: rev.savedAt,
    visitDate: rev.visitDate,
    type: rev.type,
  };
  if (rev.label) out.label = rev.label;
  if (rev.chiefComplaints) out.chiefComplaints = rev.chiefComplaints;
  if (rev.diagnosis) out.diagnosis = rev.diagnosis;
  if (rev.prescription) out.prescription = rev.prescription;
  if (rev.handwrittenNote) out.handwrittenNote = rev.handwrittenNote;
  if (rev.handwrittenStrokes) out.handwrittenStrokes = rev.handwrittenStrokes;
  return out;
}

export function buildInitialNoteHistory(
  patient: Pick<
    PatientRecord,
    | "visitDate"
    | "createdAt"
    | "chiefComplaints"
    | "diagnosis"
    | "prescription"
    | "handwrittenNote"
    | "handwrittenStrokes"
  >
): NoteRevision[] {
  if (
    !patient.handwrittenNote &&
    !patient.handwrittenStrokes &&
    !patient.chiefComplaints &&
    !patient.prescription
  ) {
    return [];
  }
  return [
    cleanNoteRevision({
      revisionId: `rev_init_${Date.now()}`,
      savedAt: patient.createdAt || new Date().toISOString(),
      visitDate: patient.visitDate || new Date().toISOString().slice(0, 10),
      type: "initial",
      label: "Initial Consultation Note",
      chiefComplaints: patient.chiefComplaints,
      diagnosis: patient.diagnosis,
      prescription: patient.prescription,
      handwrittenNote: patient.handwrittenNote || undefined,
      handwrittenStrokes: patient.handwrittenStrokes || undefined,
    }),
  ];
}

export function mergePatientUpdateWithHistory(
  existing: PatientRecord,
  updateData: Partial<PatientRecord> & { visitNotes?: string },
  isRevisit: boolean,
  nowIso: string
): PatientRecord {
  const visitDate = updateData.visitDate || existing.visitDate || nowIso.slice(0, 10);

  // Backfill noteHistory if existing patient was recorded before revision tracking
  let history: NoteRevision[] = Array.isArray(existing.noteHistory)
    ? [...existing.noteHistory]
    : [];
  if (history.length === 0) {
    history = buildInitialNoteHistory(existing);
  }

  // Also ensure any existing visitHistory items with handwritten notes aren't forgotten
  const nextHandwrittenNote =
    "handwrittenNote" in updateData
      ? updateData.handwrittenNote || undefined
      : existing.handwrittenNote || undefined;
  const nextHandwrittenStrokes =
    "handwrittenStrokes" in updateData
      ? updateData.handwrittenStrokes || undefined
      : existing.handwrittenStrokes || undefined;

  const nextComplaints =
    updateData.chiefComplaints ?? existing.chiefComplaints ?? "";
  const nextDiagnosis = updateData.diagnosis ?? existing.diagnosis ?? "";
  const nextPrescription = updateData.prescription ?? existing.prescription ?? "";

  const noteChanged =
    nextHandwrittenNote !== (existing.handwrittenNote || undefined) ||
    nextHandwrittenStrokes !== (existing.handwrittenStrokes || undefined) ||
    nextComplaints !== (existing.chiefComplaints || "") ||
    nextDiagnosis !== (existing.diagnosis || "") ||
    nextPrescription !== (existing.prescription || "");

  if (isRevisit) {
    const newVisit: ClinicalVisit = {
      visitId: `v_${Date.now()}`,
      visitDate,
      chiefComplaints: nextComplaints || existing.chiefComplaints,
      diagnosis: nextDiagnosis || existing.diagnosis,
      prescription: nextPrescription || existing.prescription,
      notes: updateData.visitNotes || "",
      handwrittenNote: nextHandwrittenNote,
      handwrittenStrokes: nextHandwrittenStrokes,
      extraFreeformNotes: updateData.extraFreeformNotes,
      nextFollowUpDate: updateData.nextFollowUpDate,
      recordedAt: nowIso,
    };

    const revCount = history.length + 1;
    history.push(
      cleanNoteRevision({
        revisionId: `rev_${Date.now()}`,
        savedAt: nowIso,
        visitDate,
        type: "revisit",
        label: `Follow-up Visit #${(existing.totalVisits || 1) + 1}`,
        chiefComplaints: nextComplaints,
        diagnosis: nextDiagnosis,
        prescription: nextPrescription,
        handwrittenNote: nextHandwrittenNote,
        handwrittenStrokes: nextHandwrittenStrokes,
      })
    );

    // Trim oldest stroke vectors if history grows large (keeps all PNG snapshots intact up to 16 entries)
    if (history.length > 16) {
      history = history.slice(-16);
    }
    void revCount;

    const updatedHistory = existing.visitHistory
      ? [...existing.visitHistory, newVisit]
      : [newVisit];

    const safeUpdates = pickSafeUpdateFields(updateData);

    return {
      ...existing,
      ...safeUpdates,
      handwrittenNote: nextHandwrittenNote ?? existing.handwrittenNote,
      handwrittenStrokes: nextHandwrittenStrokes ?? existing.handwrittenStrokes,
      totalVisits: (existing.totalVisits || 1) + 1,
      visitHistory: updatedHistory,
      noteHistory: history.map(cleanNoteRevision),
      updatedAt: nowIso,
    };
  }

  // General Edit Details: preserve previous note revision whenever notes/prescription changed
  if (
    noteChanged &&
    (nextHandwrittenNote || nextComplaints || nextPrescription)
  ) {
    const revNum = history.length + 1;
    history.push(
      cleanNoteRevision({
        revisionId: `rev_${Date.now()}`,
        savedAt: nowIso,
        visitDate,
        type: "edit",
        label: `Note Update #${revNum}`,
        chiefComplaints: nextComplaints,
        diagnosis: nextDiagnosis,
        prescription: nextPrescription,
        handwrittenNote: nextHandwrittenNote,
        handwrittenStrokes: nextHandwrittenStrokes,
      })
    );
    if (history.length > 16) {
      history = history.slice(-16);
    }
  }

  const safeUpdates = pickSafeUpdateFields(updateData);

  return {
    ...existing,
    ...safeUpdates,
    handwrittenNote: nextHandwrittenNote,
    handwrittenStrokes: nextHandwrittenStrokes,
    noteHistory: history.map(cleanNoteRevision),
    updatedAt: nowIso,
  };
}

const PLACEHOLDER_PRESCRIPTIONS = new Set([
  "",
  "see handwritten note",
  "under observation",
]);

/** Return true when a prescription value is empty or a default placeholder label. */
export function isPlaceholderPrescription(value?: string): boolean {
  return PLACEHOLDER_PRESCRIPTIONS.has((value ?? "").trim().toLowerCase());
}

/** Generate the next sequential clinical patient number (e.g. DSH-2026-0001). */
export function generateNextPatientNo(
  existing: Array<Pick<PatientRecord, "patientNo">>,
  targetYear: number = new Date().getFullYear()
): string {
  const prefix = `DSH-${targetYear}-`;
  const used = new Set<number>();
  let maxSeq = 0;

  for (const record of existing) {
    const raw = (record.patientNo || "").trim();
    if (!raw.startsWith(prefix)) continue;
    const suffix = raw.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    const num = Number.parseInt(suffix, 10);
    if (Number.isFinite(num) && num > 0) {
      used.add(num);
      if (num > maxSeq) maxSeq = num;
    }
  }

  let candidate = maxSeq + 1;
  while (used.has(candidate)) {
    candidate += 1;
  }
  return `${prefix}${String(candidate).padStart(4, "0")}`;
}

function getRecordYear(record: Pick<PatientRecord, "patientNo" | "createdAt" | "visitDate">): number {
  const match = /^DSH-(\d{4})-/.exec((record.patientNo || "").trim());
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (parsed >= 2000 && parsed <= 2100) return parsed;
  }
  const dateSource = record.createdAt || record.visitDate;
  if (dateSource) {
    const parsedYear = new Date(dateSource).getFullYear();
    if (Number.isFinite(parsedYear) && parsedYear >= 2000) return parsedYear;
  }
  return new Date().getFullYear();
}

/**
 * Detect legacy random/duplicate/malformed patient numbers and compute chronological
 * sequential replacements (DSH-YYYY-0001, DSH-YYYY-0002, ...).
 * Preserves valid sequential records even if an earlier record was deleted.
 */
export function findOutOfSequencePatientUpdates(
  patients: PatientRecord[]
): Array<{ id: string; patientNo: string }> {
  const byYear = new Map<number, PatientRecord[]>();
  for (const p of patients) {
    const y = getRecordYear(p);
    const list = byYear.get(y);
    if (list) list.push(p);
    else byYear.set(y, [p]);
  }

  const updates: Array<{ id: string; patientNo: string }> = [];

  for (const [year, group] of byYear.entries()) {
    const prefix = `DSH-${year}-`;
    const seenNos = new Set<string>();
    let needsRepair = false;

    for (const p of group) {
      const no = (p.patientNo || "").trim();
      const match = new RegExp(`^DSH-${year}-(\\d{4,})$`).exec(no);
      if (!match || seenNos.has(no)) {
        needsRepair = true;
        break;
      }
      seenNos.add(no);
      const num = Number.parseInt(match[1], 10);
      // Detect old Math.random() 4-digit IDs (1000..9999) when clinic doesn't have >= 999 patients that year
      if (num >= 1000 && group.length < 500) {
        needsRepair = true;
        break;
      }
    }

    if (!needsRepair) continue;

    const chronological = [...group].sort((a, b) => {
      const ca = new Date(a.createdAt || a.visitDate || 0).getTime();
      const cb = new Date(b.createdAt || b.visitDate || 0).getTime();
      if (ca !== cb) return ca - cb;
      const va = new Date(a.visitDate || 0).getTime();
      const vb = new Date(b.visitDate || 0).getTime();
      if (va !== vb) return va - vb;
      return a.id.localeCompare(b.id);
    });

    chronological.forEach((p, idx) => {
      const expected = `${prefix}${String(idx + 1).padStart(4, "0")}`;
      if (p.patientNo !== expected) {
        updates.push({ id: p.id, patientNo: expected });
      }
    });
  }

  return updates;
}
