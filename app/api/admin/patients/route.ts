import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import fs from "fs/promises";
import path from "path";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/admin-auth";
import { PatientRecord, ClinicalVisit } from "@/lib/patient-types";
import { INITIAL_SAMPLE_PATIENTS } from "@/lib/sample-patients";

const DATA_DIR = path.join(process.cwd(), "data");
const PATIENTS_FILE = path.join(DATA_DIR, "patients.json");

let isDataDirEnsured = false;
let writeQueue: Promise<unknown> = Promise.resolve();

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

async function readPatients(): Promise<PatientRecord[]> {
  try {
    const raw = await fs.readFile(PATIENTS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Malformed patients file");
    return parsed as PatientRecord[];
  } catch (error) {
    if (isENOENT(error)) {
      // Seed with initial realistic clinical records
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(PATIENTS_FILE, JSON.stringify(INITIAL_SAMPLE_PATIENTS, null, 2));
      return INITIAL_SAMPLE_PATIENTS;
    }
    throw error;
  }
}

async function writePatients(records: PatientRecord[]): Promise<void> {
  if (!isDataDirEnsured) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    isDataDirEnsured = true;
  }
  await fs.writeFile(PATIENTS_FILE, JSON.stringify(records, null, 2));
}

// Generate sequential clinical patient number: DSH-2025-0001
function generateNextPatientNo(existing: PatientRecord[]): string {
  const year = new Date().getFullYear();
  const count = existing.length + 1;
  return `DSH-${year}-${String(count).padStart(4, "0")}`;
}

async function checkAuth(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;
  const payload = await verifySessionToken(token);
  return payload !== null;
}

// GET /api/admin/patients - Fetch all patients
export async function GET() {
  try {
    const authorized = await checkAuth();
    if (!authorized) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const patients = await readPatients();
    // Sort newest first
    patients.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ ok: true, patients });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load patients";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

// POST /api/admin/patients - Add new patient record
export async function POST(request: Request) {
  try {
    const authorized = await checkAuth();
    if (!authorized) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      fullName,
      age,
      dob,
      gender = "Female",
      phone,
      email,
      address,
      chiefComplaints,
      pastMedicalHistory = "",
      allergies = "",
      visitDate,
      diagnosis,
      prescription,
      nextFollowUpDate = "",
      visitNotes = "",
      handwrittenNote = "",
      handwrittenStrokes = "",
      extraFreeformNotes,
    } = body;

    if (!fullName || typeof fullName !== "string" || !fullName.trim()) {
      return NextResponse.json(
        { ok: false, error: "Patient Full Name is required" },
        { status: 400 }
      );
    }

    const patientPhone = phone ? String(phone).trim() : "Not Provided";
    const patientComplaints = chiefComplaints?.trim() || "General clinical consultation";
    const patientDiagnosis = diagnosis?.trim() || "Homoeopathic Case Evaluation";
    const patientPrescription = prescription?.trim() || "Under observation";

    const nowIso = new Date().toISOString();
    const recordVisitDate = visitDate || nowIso.slice(0, 10);

    const newPatient = await withLock(async () => {
      const records = await readPatients();
      const patientNo = generateNextPatientNo(records);
      const id = `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const initialVisit: ClinicalVisit = {
        visitId: `v_${Date.now()}`,
        visitDate: recordVisitDate,
        chiefComplaints: patientComplaints,
        diagnosis: patientDiagnosis,
        prescription: patientPrescription,
        notes: visitNotes,
        handwrittenNote: handwrittenNote || undefined,
        handwrittenStrokes: handwrittenStrokes || undefined,
        extraFreeformNotes: extraFreeformNotes || undefined,
        nextFollowUpDate: nextFollowUpDate || undefined,
        recordedAt: nowIso,
      };

      const patient: PatientRecord = {
        id,
        patientNo,
        fullName: fullName.trim(),
        age: Number(age) || age,
        dob: dob || undefined,
        gender,
        phone: patientPhone,
        email: email ? email.trim() : undefined,
        address: address ? address.trim() : "",
        chiefComplaints: patientComplaints,
        pastMedicalHistory: pastMedicalHistory ? pastMedicalHistory.trim() : "",
        allergies: allergies ? allergies.trim() : "",
        handwrittenNote: handwrittenNote || undefined,
        handwrittenStrokes: handwrittenStrokes || undefined,
        extraFreeformNotes: extraFreeformNotes || undefined,
        visitDate: recordVisitDate,
        diagnosis: patientDiagnosis,
        prescription: patientPrescription,
        nextFollowUpDate: nextFollowUpDate || undefined,
        totalVisits: 1,
        visitHistory: [initialVisit],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      records.unshift(patient);
      await writePatients(records);
      return patient;
    });

    return NextResponse.json({ ok: true, patient: newPatient }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create patient";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

// PUT /api/admin/patients - Update patient or append revisit
export async function PUT(request: Request) {
  try {
    const authorized = await checkAuth();
    if (!authorized) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { id, isRevisit, ...updateData } = body;

    if (!id) {
      return NextResponse.json({ ok: false, error: "Patient ID required" }, { status: 400 });
    }

    const updatedPatient = await withLock(async () => {
      const records = await readPatients();
      const index = records.findIndex((p) => p.id === id);

      if (index === -1) {
        throw new Error("Patient record not found");
      }

      const existing = records[index];
      const nowIso = new Date().toISOString();

      if (isRevisit) {
        // Appending a new revisit to clinical history
        const newVisit: ClinicalVisit = {
          visitId: `v_${Date.now()}`,
          visitDate: updateData.visitDate || nowIso.slice(0, 10),
          chiefComplaints: updateData.chiefComplaints || existing.chiefComplaints,
          diagnosis: updateData.diagnosis || existing.diagnosis,
          prescription: updateData.prescription || existing.prescription,
          notes: updateData.visitNotes || "",
          handwrittenNote: updateData.handwrittenNote || undefined,
          handwrittenStrokes: updateData.handwrittenStrokes || undefined,
          extraFreeformNotes: updateData.extraFreeformNotes || undefined,
          nextFollowUpDate: updateData.nextFollowUpDate || undefined,
          recordedAt: nowIso,
        };

        const updatedHistory = existing.visitHistory ? [...existing.visitHistory, newVisit] : [newVisit];

        records[index] = {
          ...existing,
          ...updateData,
          totalVisits: (existing.totalVisits || 1) + 1,
          visitHistory: updatedHistory,
          updatedAt: nowIso,
        };
      } else {
        // Updating general details
        records[index] = {
          ...existing,
          ...updateData,
          updatedAt: nowIso,
        };
      }

      await writePatients(records);
      return records[index];
    });

    return NextResponse.json({ ok: true, patient: updatedPatient });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update patient";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

// DELETE /api/admin/patients - Delete patient by ID
export async function DELETE(request: Request) {
  try {
    const authorized = await checkAuth();
    if (!authorized) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ ok: false, error: "Patient ID required" }, { status: 400 });
    }

    await withLock(async () => {
      const records = await readPatients();
      const filtered = records.filter((p) => p.id !== id);
      if (filtered.length === records.length) {
        throw new Error("Patient not found");
      }
      await writePatients(filtered);
    });

    return NextResponse.json({ ok: true, message: "Patient deleted successfully" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete patient";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
