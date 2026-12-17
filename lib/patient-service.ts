import { HandwrittenPage, PatientRecord, PatientFormData } from "./patient-types";

/**
 * Zero-Trust Client Data Service
 * All patient EHR reads/writes pass strictly through authenticated server API routes
 * (`/api/admin/patients`) with HttpOnly session verification & field-level encryption at rest.
 * Direct browser-to-Firestore access is intentionally disabled.
 */

export async function getPatients(options?: {
  page?: number;
  limit?: number;
  fetchAll?: boolean;
}): Promise<{
  patients: PatientRecord[];
  total: number;
  page: number;
  hasMore: boolean;
  source: "firestore" | "local-api";
  firestoreError?: string;
}> {
  const limit = options?.limit ?? 200;
  const startPage = options?.page ?? 1;
  const fetchAll = options?.fetchAll ?? true;

  const firstRes = await fetch(
    `/api/admin/patients?page=${startPage}&limit=${limit}`,
    { cache: "no-store" }
  );
  if (!firstRes.ok) {
    throw new Error(`Failed to load patients (${firstRes.status})`);
  }
  const firstJson = (await firstRes.json()) as {
    patients?: PatientRecord[];
    total?: number;
    page?: number;
    hasMore?: boolean;
    source?: "firestore" | "local-api";
    firestoreError?: string;
  };

  const allPatients = [...(firstJson.patients || [])];
  const total = firstJson.total ?? allPatients.length;
  let hasMore = Boolean(firstJson.hasMore ?? allPatients.length < total);
  let nextPage = (firstJson.page ?? startPage) + 1;
  const source = firstJson.source === "firestore" ? "firestore" : "local-api";

  if (fetchAll) {
    while (hasMore) {
      const nextRes = await fetch(
        `/api/admin/patients?page=${nextPage}&limit=${limit}`,
        { cache: "no-store" }
      );
      if (!nextRes.ok) break;
      const nextJson = (await nextRes.json()) as {
        patients?: PatientRecord[];
        total?: number;
        hasMore?: boolean;
      };
      const batch = nextJson.patients || [];
      if (batch.length === 0) {
        hasMore = false;
        break;
      }
      allPatients.push(...batch);
      hasMore = Boolean(nextJson.hasMore ?? allPatients.length < (nextJson.total ?? total));
      nextPage += 1;
    }
  }

  return {
    patients: allPatients,
    total,
    page: startPage,
    hasMore,
    source,
    firestoreError: firstJson.firestoreError,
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

/** Fetch a historical multi-page handwritten note revision by noteRefId. */
export async function getHandwrittenNoteById(
  patientId: string,
  noteId: string
): Promise<{
  noteId: string;
  pageCount: number;
  pages: HandwrittenPage[];
}> {
  const res = await fetch(
    `/api/admin/patients?id=${encodeURIComponent(patientId)}&noteId=${encodeURIComponent(noteId)}`,
    { cache: "no-store" }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load handwritten note");
  }
  const json = (await res.json()) as {
    note: { noteId: string; pageCount: number; pages: HandwrittenPage[] };
  };
  return json.note;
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
