import { PatientRecord, PatientFormData } from "./patient-types";

/**
 * Zero-Trust Client Data Service
 * All patient EHR reads/writes pass strictly through authenticated server API routes
 * (`/api/admin/patients`) with HttpOnly session verification & field-level encryption at rest.
 * Direct browser-to-Firestore access is intentionally disabled.
 */

export async function getPatients(): Promise<{
  patients: PatientRecord[];
  source: "firestore" | "local-api";
  firestoreError?: string;
}> {
  const res = await fetch("/api/admin/patients", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load patients (${res.status})`);
  }
  const json = (await res.json()) as {
    patients?: PatientRecord[];
    source?: "firestore" | "local-api";
  };
  return {
    patients: json.patients || [],
    source: json.source === "firestore" ? "firestore" : "local-api",
  };
}

/** Lazy-fetch a single full decrypted patient record (with handwritten notes & visit history). */
export async function getPatientById(id: string): Promise<PatientRecord> {
  const res = await fetch(
    `/api/admin/patients?id=${encodeURIComponent(id)}`,
    { cache: "no-store" }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load patient details");
  }
  const json = (await res.json()) as { patient: PatientRecord };
  return json.patient;
}

/** Explicitly fetch full patient fields for authorized CSV export (audit logged server-side). */
export async function fetchFullPatientsForExport(): Promise<
  Array<Record<string, unknown>>
> {
  const res = await fetch("/api/admin/patients?export=csv_full", {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to export patient records");
  }
  const json = (await res.json()) as { patients?: Array<Record<string, unknown>> };
  return json.patients || [];
}

export async function createPatient(formData: PatientFormData): Promise<{
  patient: PatientRecord;
  source: "firestore" | "local-api";
}> {
  const res = await fetch("/api/admin/patients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formData),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to create patient");
  }

  const json = (await res.json()) as {
    patient: PatientRecord;
    source?: "firestore" | "local-api";
  };
  return {
    patient: json.patient,
    source: json.source === "firestore" ? "firestore" : "local-api",
  };
}

export async function updatePatient(
  id: string,
  data: Partial<PatientRecord> & { isRevisit?: boolean; visitNotes?: string }
): Promise<{ patient: PatientRecord; source: "firestore" | "local-api" }> {
  const res = await fetch("/api/admin/patients", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...data }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update patient");
  }

  const json = (await res.json()) as {
    patient: PatientRecord;
    source?: "firestore" | "local-api";
  };
  return {
    patient: json.patient,
    source: json.source === "firestore" ? "firestore" : "local-api",
  };
}

export async function deletePatient(id: string): Promise<void> {
  const res = await fetch(`/api/admin/patients?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to delete patient");
  }
}
