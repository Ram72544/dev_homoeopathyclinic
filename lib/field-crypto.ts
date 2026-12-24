import crypto from "node:crypto";
import type {
  ClinicalVisit,
  ExtraFreeformNotes,
  NoteRevision,
  PatientRecord,
} from "@/lib/patient-types";

const ENC_PREFIX = "enc:v1:";
const KEY_SALT = Buffer.from("dr-sheetal-clinic-ehr-field-encryption-v1", "utf8");
const KEY_INFO = Buffer.from("aes-256-gcm-patient-fields", "utf8");

function deriveFieldKey(): Buffer | null {
  const rawMaterial =
    process.env.PATIENT_DATA_ENCRYPTION_KEY?.trim() ||
    process.env.ADMIN_SECRET?.trim();
  if (!rawMaterial || rawMaterial.length < 32) {
    return null;
  }
  const derived = crypto.hkdfSync(
    "sha256",
    Buffer.from(rawMaterial, "utf8"),
    KEY_SALT,
    KEY_INFO,
    32
  );
  return Buffer.from(derived);
}

/** Encrypt a sensitive string field using AES-256-GCM (authenticated encryption). */
export function encryptField(plaintext: string): string {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(ENC_PREFIX)) return plaintext;
  const key = deriveFieldKey();
  if (!key) return plaintext;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

/** Decrypt an AES-256-GCM field; transparently passes through legacy plaintext values. */
export function decryptField(value: string): string {
  if (!value || !value.startsWith(ENC_PREFIX)) return value;
  const key = deriveFieldKey();
  if (!key) return value;

  const parts = value.slice(ENC_PREFIX.length).split(".");
  if (parts.length !== 3) return value;

  try {
    const [ivB64, tagB64, ctB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const ct = Buffer.from(ctB64, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

function mapExtraNotes(
  extra: ExtraFreeformNotes | undefined,
  fn: (v: string) => string
): ExtraFreeformNotes | undefined {
  if (!extra) return undefined;
  const out: ExtraFreeformNotes = {};
  for (const [k, v] of Object.entries(extra)) {
    if (typeof v === "string" && v) {
      out[k as keyof ExtraFreeformNotes] = fn(v);
    }
  }
  return out;
}

function mapVisitCrypto(
  visit: ClinicalVisit,
  fn: (v: string) => string
): ClinicalVisit {
  return {
    ...visit,
    chiefComplaints: fn(visit.chiefComplaints || ""),
    diagnosis: fn(visit.diagnosis || ""),
    prescription: fn(visit.prescription || ""),
    notes: visit.notes ? fn(visit.notes) : undefined,
    handwrittenNote: visit.handwrittenNote ? fn(visit.handwrittenNote) : undefined,
    handwrittenStrokes: visit.handwrittenStrokes
      ? fn(visit.handwrittenStrokes)
      : undefined,
    extraFreeformNotes: mapExtraNotes(visit.extraFreeformNotes, fn),
  };
}

function mapNoteRevCrypto(
  rev: NoteRevision,
  fn: (v: string) => string
): NoteRevision {
  return {
    ...rev,
    chiefComplaints: rev.chiefComplaints ? fn(rev.chiefComplaints) : undefined,
    diagnosis: rev.diagnosis ? fn(rev.diagnosis) : undefined,
    prescription: rev.prescription ? fn(rev.prescription) : undefined,
    handwrittenNote: rev.handwrittenNote ? fn(rev.handwrittenNote) : undefined,
    handwrittenStrokes: rev.handwrittenStrokes
      ? fn(rev.handwrittenStrokes)
      : undefined,
  };
}

function mapPatientCrypto(
  record: PatientRecord,
  fn: (v: string) => string
): PatientRecord {
  return {
    ...record,
    phone: fn(record.phone || ""),
    email: record.email ? fn(record.email) : undefined,
    address: record.address ? fn(record.address) : "",
    chiefComplaints: fn(record.chiefComplaints || ""),
    pastMedicalHistory: record.pastMedicalHistory
      ? fn(record.pastMedicalHistory)
      : "",
    allergies: record.allergies ? fn(record.allergies) : "",
    diagnosis: fn(record.diagnosis || ""),
    prescription: fn(record.prescription || ""),
    handwrittenNote: record.handwrittenNote
      ? fn(record.handwrittenNote)
      : undefined,
    handwrittenStrokes: record.handwrittenStrokes
      ? fn(record.handwrittenStrokes)
      : undefined,
    extraFreeformNotes: mapExtraNotes(record.extraFreeformNotes, fn),
    visitHistory: Array.isArray(record.visitHistory)
      ? record.visitHistory.map((v) => mapVisitCrypto(v, fn))
      : [],
    noteHistory: Array.isArray(record.noteHistory)
      ? record.noteHistory.map((n) => mapNoteRevCrypto(n, fn))
      : undefined,
  };
}

/** Encrypt sensitive clinical PHI fields on a PatientRecord prior to storage. */
export function encryptPatientRecord(record: PatientRecord): PatientRecord {
  return mapPatientCrypto(record, encryptField);
}

/** Decrypt a stored PatientRecord for authorized clinical viewing. */
export function decryptPatientRecord(record: PatientRecord): PatientRecord {
  return mapPatientCrypto(record, decryptField);
}
