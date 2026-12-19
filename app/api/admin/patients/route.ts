import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/admin-auth";
import {
  ADMIN_NO_STORE_HEADERS,
  auditSecurityEvent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { logger } from "@/lib/logger";
import { PatientRecord, ClinicalVisit, HandwrittenPage } from "@/lib/patient-types";
import { INITIAL_SAMPLE_PATIENTS } from "@/lib/sample-patients";
import { getLocalDateISO } from "@/lib/local-date";
import {
  buildInitialNoteHistory,
  mergePatientUpdateWithHistory,
  generateNextPatientNo,
  findOutOfSequencePatientUpdates,
  isSafeImageDataUrl,
} from "@/lib/patient-history";
import {
  decryptField,
  decryptPatientRecord,
  encryptField,
  encryptPatientRecord,
} from "@/lib/field-crypto";
import {
  FirestoreError,
  fsDeletePatient,
  fsGetHandwrittenNote,
  fsGetPatient,
  fsListPatients,
  fsSaveHandwrittenNote,
  fsSavePatient,
  isServerFirestoreConfigured,
} from "@/lib/server-firestore";

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "clinic-data")
  : path.join(process.cwd(), "data");
const PATIENTS_FILE = path.join(DATA_DIR, "patients.json");
const HANDWRITTEN_DIR = path.join(DATA_DIR, "handwritten-notes");

let isDataDirEnsured = false;
let writeQueue: Promise<unknown> = Promise.resolve();

const extraFreeformSchema = z
  .object({
    patientName: z.string().trim().max(200).optional(),
    phone: z.string().trim().max(50).optional(),
    diagnosis: z.string().trim().max(3000).optional(),
    allergies: z.string().trim().max(1500).optional(),
    pastMedicalHistory: z.string().trim().max(4000).optional(),
    address: z.string().trim().max(500).optional(),
    email: z.string().trim().max(120).optional(),
  })
  .strict()
  .optional();

const handwrittenNoteSchema = z
  .string()
  .max(6_000_000)
  .refine(
    (v) => v === "" || isSafeImageDataUrl(v),
    "Invalid handwrittenNote image format"
  )
  .optional()
  .default("");

const handwrittenPageSchema = z.object({
  pageIndex: z.number().int().min(0).max(49),
  imageDataUrl: z
    .string()
    .max(2_000_000)
    .refine(
      (v) => v === "" || isSafeImageDataUrl(v),
      "Invalid handwritten page image format"
    )
    .optional(),
  strokesJson: z.string().max(1_000_000).optional(),
});

import {
  INVALID_MOBILE_MESSAGE,
  isValidOptionalIndianMobile,
} from "@/lib/phone-validation";

const EMAIL_CHECK_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidOptionalEmail(val: string | undefined): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return EMAIL_CHECK_RE.test(trimmed);
}

const patientPayloadBase = {
  age: z
    .union([z.number().min(0).max(150), z.string().trim().max(20)])
    .optional(),
  dob: z.string().trim().max(30).optional(),
  gender: z.enum(["Female", "Male", "Child"]).optional(),
  phone: z
    .string()
    .trim()
    .max(25)
    .optional()
    .refine(isValidOptionalIndianMobile, INVALID_MOBILE_MESSAGE),
  email: z
    .string()
    .trim()
    .max(120)
    .optional()
    .refine(isValidOptionalEmail, "Enter a valid email address"),
  address: z.string().trim().max(500).optional(),
  chiefComplaints: z.string().trim().max(4000).optional(),
  pastMedicalHistory: z.string().trim().max(4000).optional().default(""),
  allergies: z.string().trim().max(1500).optional().default(""),
  visitDate: z.string().trim().max(30).optional(),
  diagnosis: z.string().trim().max(3000).optional(),
  prescription: z.string().trim().max(4000).optional(),
  nextFollowUpDate: z.string().trim().max(30).optional().default(""),
  visitNotes: z.string().trim().max(2000).optional().default(""),
  handwrittenNote: handwrittenNoteSchema,
  handwrittenStrokes: z.string().max(4_000_000).optional().default(""),
  handwrittenPages: z.array(handwrittenPageSchema).max(20).optional(),
  extraFreeformNotes: extraFreeformSchema,
};

const createPatientSchema = z.object({
  ...patientPayloadBase,
  fullName: z.string().trim().min(1, "Patient Full Name is required").max(100),
  gender: z.enum(["Female", "Male", "Child"]).optional().default("Female"),
});

const updatePatientSchema = z.object({
  ...patientPayloadBase,
  id: z.string().trim().min(1, "Patient ID required").max(128),
  isRevisit: z.boolean().optional(),
  fullName: z.string().trim().min(1).max(100).optional(),
});

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const job = writeQueue.then(() => fn());
  writeQueue = job.catch(() => undefined);
  return job;
}

function isENOENT(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}

async function readLocalPatients(): Promise<PatientRecord[]> {
  try {
    const raw = await fs.readFile(PATIENTS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Malformed patients file");
    return (parsed as PatientRecord[]).map(decryptPatientRecord);
  } catch (error) {
    if (isENOENT(error)) {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const encryptedSeed = INITIAL_SAMPLE_PATIENTS.map(encryptPatientRecord);
      await fs.writeFile(PATIENTS_FILE, JSON.stringify(encryptedSeed, null, 2));
      return INITIAL_SAMPLE_PATIENTS;
    }
    throw error;
  }
}

async function writeLocalPatients(records: PatientRecord[]): Promise<void> {
  if (!isDataDirEnsured) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    isDataDirEnsured = true;
  }
  const encrypted = records.map(encryptPatientRecord);
  await fs.writeFile(PATIENTS_FILE, JSON.stringify(encrypted, null, 2));
}

function projectPatientSummary(p: PatientRecord): PatientRecord {
  const hasNote = Boolean(
    p.hasHandwrittenNote ||
      p.activeNoteId ||
      (p.notePageCount && p.notePageCount > 0) ||
      p.handwrittenNote ||
      p.handwrittenStrokes ||
      p.noteHistory?.some((n) =>
        Boolean(n.noteRefId || n.handwrittenNote || n.handwrittenStrokes)
      ) ||
      p.visitHistory?.some((v) =>
        Boolean(v.noteRefId || v.handwrittenNote || v.handwrittenStrokes)
      )
  );
  return {
    id: p.id,
    patientNo: p.patientNo,
    fullName: p.fullName,
    age: p.age,
    dob: p.dob,
    gender: p.gender,
    phone: p.phone,
    address: p.address || "",
    chiefComplaints: p.chiefComplaints || "",
    visitDate: p.visitDate,
    diagnosis: p.diagnosis || "",
    prescription: p.prescription || "",
    nextFollowUpDate: p.nextFollowUpDate,
    totalVisits: p.visitHistory?.length || p.totalVisits || 1,
    visitHistory: [],
    activeNoteId: p.activeNoteId,
    notePageCount: p.notePageCount,
    hasHandwrittenNote: hasNote,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

interface LocalStoredNote {
  noteId: string;
  patientId: string;
  pageCount: number;
  pages: HandwrittenPage[];
  updatedAt: string;
}

function getLocalNoteFile(patientId: string, noteId: string): string {
  const safePid = patientId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeNid = noteId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(HANDWRITTEN_DIR, safePid, `${safeNid}.json`);
}

async function saveLocalHandwrittenNote(
  patientId: string,
  noteId: string,
  pages: HandwrittenPage[],
  updatedAt: string
): Promise<void> {
  const filePath = getLocalNoteFile(patientId, noteId);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const encryptedPages = pages.map((pg, idx) => ({
    pageIndex: Number.isFinite(pg.pageIndex) ? pg.pageIndex : idx,
    imageDataUrl: pg.imageDataUrl ? encryptField(pg.imageDataUrl) : undefined,
    strokesJson: pg.strokesJson ? encryptField(pg.strokesJson) : undefined,
  }));
  const payload: LocalStoredNote = {
    noteId,
    patientId,
    pageCount: encryptedPages.length,
    pages: encryptedPages,
    updatedAt,
  };
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2));
}

async function readLocalHandwrittenNote(
  patientId: string,
  noteId: string
): Promise<LocalStoredNote | null> {
  try {
    const raw = await fs.readFile(getLocalNoteFile(patientId, noteId), "utf8");
    const parsed = JSON.parse(raw) as LocalStoredNote;
    if (!parsed || !Array.isArray(parsed.pages)) return null;
    return {
      ...parsed,
      pages: parsed.pages.map((pg, idx) => ({
        pageIndex: Number.isFinite(pg.pageIndex) ? pg.pageIndex : idx,
        imageDataUrl: pg.imageDataUrl ? decryptField(pg.imageDataUrl) : undefined,
        strokesJson: pg.strokesJson ? decryptField(pg.strokesJson) : undefined,
      })),
    };
  } catch (error) {
    if (isENOENT(error)) return null;
    throw error;
  }
}

async function deleteLocalHandwrittenNotes(patientId: string): Promise<void> {
  const safePid = patientId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const dir = path.join(HANDWRITTEN_DIR, safePid);
  await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
}

function normalizeIncomingPages(data: {
  handwrittenPages?: HandwrittenPage[];
  handwrittenNote?: string;
  handwrittenStrokes?: string;
}): HandwrittenPage[] {
  if (Array.isArray(data.handwrittenPages) && data.handwrittenPages.length > 0) {
    return data.handwrittenPages
      .map((p, idx) => ({
        pageIndex: Number.isFinite(p.pageIndex) ? p.pageIndex : idx,
        imageDataUrl: p.imageDataUrl || undefined,
        strokesJson: p.strokesJson || undefined,
      }))
      .filter((p) => Boolean(p.imageDataUrl || p.strokesJson));
  }
  if (data.handwrittenNote || data.handwrittenStrokes) {
    return [
      {
        pageIndex: 0,
        imageDataUrl: data.handwrittenNote || undefined,
        strokesJson: data.handwrittenStrokes || undefined,
      },
    ];
  }
  return [];
}

function buildErrorResponse(error: unknown, fallbackMessage: string) {
  if (error instanceof FirestoreError && error.isPayloadTooLarge) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error.message ||
          "Handwritten note exceeds per-page storage limit. Split notes across additional pages or reduce strokes.",
      },
      { status: 413, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
  return NextResponse.json(
    { ok: false, error: fallbackMessage },
    { status: 500, headers: ADMIN_NO_STORE_HEADERS }
  );
}

async function checkAuth(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;
  const payload = await verifySessionToken(token);
  return payload !== null;
}

// GET /api/admin/patients - Projected summary list, single detail (?id=), or full CSV export (?export=csv_full)
export async function GET(request: Request) {
  const ip = getClientIp(request);
  try {
    const authorized = await checkAuth();
    if (!authorized) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/patients",
        method: "GET",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const { searchParams } = new URL(request.url);
    const singleId = searchParams.get("id")?.trim();
    const noteIdParam = searchParams.get("noteId")?.trim();
    const exportMode = searchParams.get("export")?.trim();
    const useFirestore = isServerFirestoreConfigured();
    const source = useFirestore ? "firestore" : "local-api";

    if (singleId) {
      if (singleId.length > 128) {
        return NextResponse.json(
          { ok: false, error: "Invalid Patient ID" },
          { status: 400, headers: ADMIN_NO_STORE_HEADERS }
        );
      }

      if (noteIdParam) {
        if (noteIdParam.length > 128) {
          return NextResponse.json(
            { ok: false, error: "Invalid Note ID" },
            { status: 400, headers: ADMIN_NO_STORE_HEADERS }
          );
        }
        const storedNote = useFirestore
          ? await fsGetHandwrittenNote(singleId, noteIdParam)
          : await readLocalHandwrittenNote(singleId, noteIdParam);
        if (!storedNote) {
          return NextResponse.json(
            { ok: false, error: "Handwritten note not found" },
            { status: 404, headers: ADMIN_NO_STORE_HEADERS }
          );
        }
        return NextResponse.json(
          { ok: true, note: storedNote, source },
          { headers: ADMIN_NO_STORE_HEADERS }
        );
      }

      const found = useFirestore
        ? await fsGetPatient(singleId)
        : await withLock(async () => {
            const list = await readLocalPatients();
            return list.find((p) => p.id === singleId) || null;
          });

      if (!found) {
        return NextResponse.json(
          { ok: false, error: "Patient record not found" },
          { status: 404, headers: ADMIN_NO_STORE_HEADERS }
        );
      }

      // Hydrate active multi-page note if stored in subcollection / local store
      const hydrated: PatientRecord = { ...found };
      if (found.activeNoteId) {
        const storedNote = useFirestore
          ? await fsGetHandwrittenNote(singleId, found.activeNoteId)
          : await readLocalHandwrittenNote(singleId, found.activeNoteId);
        if (storedNote && storedNote.pages.length > 0) {
          hydrated.handwrittenPages = storedNote.pages.map((pg, idx) => ({
            pageIndex: Number.isFinite(pg.pageIndex) ? pg.pageIndex : idx,
            imageDataUrl: pg.imageDataUrl,
            strokesJson: pg.strokesJson,
          }));
          if (!hydrated.handwrittenNote) {
            hydrated.handwrittenNote = storedNote.pages.find((pg) => pg.imageDataUrl)?.imageDataUrl;
          }
          if (!hydrated.handwrittenStrokes) {
            hydrated.handwrittenStrokes =
              storedNote.pages.length === 1
                ? storedNote.pages[0].strokesJson
                : JSON.stringify({
                    format: "multipage-v1",
                    pages: hydrated.handwrittenPages.map((pg) => ({
                      pageIndex: pg.pageIndex,
                      strokesJson: pg.strokesJson,
                      imageDataUrl: pg.strokesJson ? undefined : pg.imageDataUrl,
                    })),
                  });
          }
        }
      }

      auditSecurityEvent("PATIENT_DETAIL_READ", {
        ip,
        patientId: singleId,
        source,
      });
      return NextResponse.json(
        { ok: true, patient: hydrated, source },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const patients = useFirestore
      ? await fsListPatients()
      : await withLock(async () => {
          const list = await readLocalPatients();
          const sequenceFixes = findOutOfSequencePatientUpdates(list);
          if (sequenceFixes.length > 0) {
            const fixMap = new Map(sequenceFixes.map((u) => [u.id, u.patientNo]));
            for (const p of list) {
              const nextNo = fixMap.get(p.id);
              if (nextNo) p.patientNo = nextNo;
            }
            await writeLocalPatients(list);
          }
          return list;
        });

    if (useFirestore) {
      const sequenceFixes = findOutOfSequencePatientUpdates(patients);
      if (sequenceFixes.length > 0) {
        const fixMap = new Map(sequenceFixes.map((u) => [u.id, u.patientNo]));
        await Promise.all(
          patients
            .filter((p) => fixMap.has(p.id))
            .map(async (p) => {
              p.patientNo = fixMap.get(p.id)!;
              await fsSavePatient(p);
            })
        );
      }
    }

    patients.sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return (b.patientNo || "").localeCompare(a.patientNo || "");
    });

    if (exportMode === "csv_full") {
      auditSecurityEvent("PATIENT_CSV_EXPORT", {
        ip,
        count: patients.length,
        source,
      });
      const exportRows = patients.map((p) => ({
        id: p.id,
        patientNo: p.patientNo,
        fullName: p.fullName,
        age: p.age,
        gender: p.gender,
        phone: p.phone,
        email: p.email || "",
        address: p.address || "",
        visitDate: p.visitDate,
        chiefComplaints: p.chiefComplaints,
        diagnosis: p.diagnosis,
        prescription: p.prescription,
        nextFollowUpDate: p.nextFollowUpDate || "",
        totalVisits: p.visitHistory?.length || p.totalVisits || 1,
      }));
      return NextResponse.json(
        { ok: true, patients: exportRows, source },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
    const limit = Math.min(
      500,
      Math.max(1, Number(searchParams.get("limit") || 200) || 200)
    );
    const start = (page - 1) * limit;
    const projected = patients.slice(start, start + limit).map(projectPatientSummary);
    const hasMore = start + projected.length < patients.length;

    auditSecurityEvent("PATIENT_LIST", {
      ip,
      page,
      returned: projected.length,
      total: patients.length,
      source,
    });

    return NextResponse.json(
      {
        ok: true,
        patients: projected,
        total: patients.length,
        page,
        limit,
        hasMore,
        nextPage: hasMore ? page + 1 : null,
        source,
      },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to load patients", "admin-patients", error);
    return NextResponse.json(
      { ok: false, error: "Failed to load patients" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}

// POST /api/admin/patients - Add new patient record
export async function POST(request: Request) {
  const ip = getClientIp(request);
  try {
    if (!verifySameOrigin(request)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/patients",
        method: "POST",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const authorized = await checkAuth();
    if (!authorized) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/patients",
        method: "POST",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = createPatientSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid patient payload",
        },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const data = parsed.data;
    const patientPhone = data.phone ? data.phone : "Not Provided";
    const patientComplaints =
      data.chiefComplaints || "General clinical consultation";
    const patientDiagnosis = data.diagnosis || "Homoeopathic Case Evaluation";
    const patientPrescription = data.prescription || "Under observation";

    const nowIso = new Date().toISOString();
    const recordVisitDate = data.visitDate || getLocalDateISO(new Date(nowIso));
    const useFirestore = isServerFirestoreConfigured();
    const incomingPages = normalizeIncomingPages(data);
    const hasIncomingNote = incomingPages.length > 0;

    const buildRecord = (existingList: PatientRecord[]): {
      patient: PatientRecord;
      noteId?: string;
    } => {
      const patientNo = generateNextPatientNo(existingList);
      const id = `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const noteId = hasIncomingNote
        ? `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : undefined;

      const initialVisit: ClinicalVisit = {
        visitId: `v_${Date.now()}`,
        visitDate: recordVisitDate,
        chiefComplaints: patientComplaints,
        diagnosis: patientDiagnosis,
        prescription: patientPrescription,
        notes: data.visitNotes,
        ...(noteId ? { noteRefId: noteId, notePageCount: incomingPages.length } : {}),
        extraFreeformNotes: data.extraFreeformNotes || undefined,
        nextFollowUpDate: data.nextFollowUpDate || undefined,
        recordedAt: nowIso,
      };

      const patient: PatientRecord = {
        id,
        patientNo,
        fullName: data.fullName,
        age: data.age ?? "",
        dob: data.dob || undefined,
        gender: data.gender,
        phone: patientPhone,
        email: data.email || undefined,
        address: data.address || "",
        chiefComplaints: patientComplaints,
        pastMedicalHistory: data.pastMedicalHistory || "",
        allergies: data.allergies || "",
        activeNoteId: noteId,
        notePageCount: noteId ? incomingPages.length : 0,
        hasHandwrittenNote: Boolean(noteId),
        extraFreeformNotes: data.extraFreeformNotes || undefined,
        noteHistory: buildInitialNoteHistory({
          visitDate: recordVisitDate,
          createdAt: nowIso,
          chiefComplaints: patientComplaints,
          diagnosis: patientDiagnosis,
          prescription: patientPrescription,
          activeNoteId: noteId,
          notePageCount: noteId ? incomingPages.length : undefined,
        }),
        visitDate: recordVisitDate,
        diagnosis: patientDiagnosis,
        prescription: patientPrescription,
        nextFollowUpDate: data.nextFollowUpDate || undefined,
        totalVisits: 1,
        visitHistory: [initialVisit],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      return { patient, noteId };
    };

    const newPatient = useFirestore
      ? await (async () => {
          const existing = await fsListPatients();
          const { patient, noteId } = buildRecord(existing);
          if (noteId) {
            await fsSaveHandwrittenNote(patient.id, noteId, incomingPages, nowIso);
          }
          await fsSavePatient(patient);
          return patient;
        })()
      : await withLock(async () => {
          const records = await readLocalPatients();
          const { patient, noteId } = buildRecord(records);
          if (noteId) {
            await saveLocalHandwrittenNote(patient.id, noteId, incomingPages, nowIso);
          }
          records.unshift(patient);
          await writeLocalPatients(records);
          return patient;
        });

    auditSecurityEvent("PATIENT_CREATE", {
      ip,
      patientId: newPatient.id,
      source: useFirestore ? "firestore" : "local-api",
    });

    return NextResponse.json(
      {
        ok: true,
        patient: projectPatientSummary(newPatient),
        source: useFirestore ? "firestore" : "local-api",
      },
      { status: 201, headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to create patient", "admin-patients", error);
    return buildErrorResponse(error, "Failed to create patient");
  }
}

// PUT /api/admin/patients - Update patient or append revisit
export async function PUT(request: Request) {
  const ip = getClientIp(request);
  try {
    if (!verifySameOrigin(request)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/patients",
        method: "PUT",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const authorized = await checkAuth();
    if (!authorized) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/patients",
        method: "PUT",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = updatePatientSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid update payload",
        },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const { id, isRevisit, ...updateData } = parsed.data;
    const nowIso = new Date().toISOString();
    const useFirestore = isServerFirestoreConfigured();
    const notePayloadProvided =
      "handwrittenPages" in (rawBody as Record<string, unknown>) ||
      "handwrittenNote" in (rawBody as Record<string, unknown>) ||
      "handwrittenStrokes" in (rawBody as Record<string, unknown>);
    const incomingPages = normalizeIncomingPages(updateData);

    const prepareMergedPatient = async (
      existing: PatientRecord
    ): Promise<PatientRecord> => {
      let noteMeta: {
        activeNoteId?: string;
        notePageCount?: number;
        noteChanged?: boolean;
        clearedNote?: boolean;
      } | undefined;

      if (notePayloadProvided) {
        if (incomingPages.length > 0) {
          const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          if (useFirestore) {
            await fsSaveHandwrittenNote(existing.id, noteId, incomingPages, nowIso);
          } else {
            await saveLocalHandwrittenNote(existing.id, noteId, incomingPages, nowIso);
          }
          noteMeta = {
            activeNoteId: noteId,
            notePageCount: incomingPages.length,
            noteChanged: true,
          };
        } else {
          noteMeta = {
            clearedNote: true,
            noteChanged: Boolean(existing.activeNoteId || existing.handwrittenNote),
          };
        }
      }

      return mergePatientUpdateWithHistory(
        existing,
        updateData,
        Boolean(isRevisit),
        nowIso,
        noteMeta
      );
    };

    const updatedPatient = useFirestore
      ? await (async () => {
          const existing = await fsGetPatient(id);
          if (!existing) return null;
          const merged = await prepareMergedPatient(existing);
          await fsSavePatient(merged);
          return merged;
        })()
      : await withLock(async () => {
          const records = await readLocalPatients();
          const index = records.findIndex((p) => p.id === id);
          if (index === -1) return null;
          records[index] = await prepareMergedPatient(records[index]);
          await writeLocalPatients(records);
          return records[index];
        });

    if (!updatedPatient) {
      return NextResponse.json(
        { ok: false, error: "Patient record not found" },
        { status: 404, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    auditSecurityEvent("PATIENT_UPDATE", {
      ip,
      patientId: id,
      isRevisit: Boolean(isRevisit),
      source: useFirestore ? "firestore" : "local-api",
    });

    return NextResponse.json(
      {
        ok: true,
        patient: projectPatientSummary(updatedPatient),
        source: useFirestore ? "firestore" : "local-api",
      },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to update patient", "admin-patients", error);
    return buildErrorResponse(error, "Failed to update patient");
  }
}

// DELETE /api/admin/patients - Delete patient by ID
export async function DELETE(request: Request) {
  const ip = getClientIp(request);
  try {
    if (!verifySameOrigin(request)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/patients",
        method: "DELETE",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const authorized = await checkAuth();
    if (!authorized) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/patients",
        method: "DELETE",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();

    if (!id || id.length > 128) {
      return NextResponse.json(
        { ok: false, error: "Valid Patient ID required" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const useFirestore = isServerFirestoreConfigured();
    const deleted = useFirestore
      ? await fsDeletePatient(id)
      : await withLock(async () => {
          const records = await readLocalPatients();
          const filtered = records.filter((p) => p.id !== id);
          if (filtered.length === records.length) {
            return false;
          }
          await deleteLocalHandwrittenNotes(id);
          await writeLocalPatients(filtered);
          return true;
        });

    if (!deleted) {
      return NextResponse.json(
        { ok: false, error: "Patient not found" },
        { status: 404, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    auditSecurityEvent("PATIENT_DELETE", {
      ip,
      patientId: id,
      source: useFirestore ? "firestore" : "local-api",
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Patient deleted successfully",
      },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to delete patient", "admin-patients", error);
    return NextResponse.json(
      { ok: false, error: "Failed to delete patient" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}
