export type Gender = "Female" | "Male" | "Child";

export interface ExtraFreeformNotes {
  patientName?: string;
  phone?: string;
  diagnosis?: string;
  allergies?: string;
  pastMedicalHistory?: string;
  address?: string;
  email?: string;
}

export interface HandwrittenPage {
  pageIndex: number;
  imageDataUrl?: string;
  strokesJson?: string;
}

export interface NoteRevision {
  revisionId: string;
  savedAt: string; // ISO string
  visitDate: string; // YYYY-MM-DD
  type: "initial" | "edit" | "revisit";
  label?: string;
  chiefComplaints?: string;
  diagnosis?: string;
  prescription?: string;
  noteRefId?: string;
  notePageCount?: number;
  handwrittenNote?: string;
  handwrittenStrokes?: string;
}

export interface ClinicalVisit {
  visitId: string;
  visitDate: string; // YYYY-MM-DD
  chiefComplaints: string;
  diagnosis: string;
  prescription: string;
  notes?: string;
  noteRefId?: string;
  notePageCount?: number;
  handwrittenNote?: string;
  handwrittenStrokes?: string;
  extraFreeformNotes?: ExtraFreeformNotes;
  nextFollowUpDate?: string; // YYYY-MM-DD
  recordedAt: string; // ISO string
}

export interface PatientRecord {
  id: string; // Firestore document ID
  patientNo: string; // e.g. "DSH-2025-001"

  // 1. Personal Details
  fullName: string;
  age: number | string;
  dob?: string;
  gender: Gender;
  phone: string;
  email?: string;
  address: string;

  // 2. Clinical Notes (Initial / Current)
  chiefComplaints: string;
  pastMedicalHistory?: string;
  allergies?: string;
  handwrittenNote?: string;
  handwrittenStrokes?: string;
  handwrittenPages?: HandwrittenPage[];
  activeNoteId?: string;
  notePageCount?: number;
  extraFreeformNotes?: ExtraFreeformNotes;
  noteHistory?: NoteRevision[];

  // 3. Visit Details (Initial / Latest)
  visitDate: string; // YYYY-MM-DD
  diagnosis: string;
  prescription: string;

  // 4. Follow-up
  nextFollowUpDate?: string; // YYYY-MM-DD

  // 5. Revisit History & Longitudinal Care Tracking
  totalVisits: number;
  visitHistory: ClinicalVisit[];
  hasHandwrittenNote?: boolean;

  // 6. Timestamps & Audit
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export type PatientFormData = Omit<PatientRecord, "id" | "patientNo" | "totalVisits" | "visitHistory" | "noteHistory" | "createdAt" | "updatedAt"> & {
  id?: string;
  patientNo?: string;
  visitNotes?: string;
};
