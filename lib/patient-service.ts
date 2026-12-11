import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";
import { PatientRecord, PatientFormData, ClinicalVisit } from "./patient-types";
import {
  buildInitialNoteHistory,
  mergePatientUpdateWithHistory,
  generateNextPatientNo,
  findOutOfSequencePatientUpdates,
} from "./patient-history";

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

const FIRESTORE_COLLECTION = "patients";

// 1. Fetch Patients (from Firestore if configured, else API)
export async function getPatients(): Promise<{
  patients: PatientRecord[];
  source: "firestore" | "local-api";
  firestoreError?: string;
}> {
  let firestoreError: string | undefined;

  if (isFirebaseConfigured() && db) {
    try {
      const q = query(collection(db, FIRESTORE_COLLECTION), orderBy("createdAt", "desc"));
      const snapshot = await getDocs(q);
      const patients: PatientRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        patients.push({
          id: docSnap.id,
          patientNo: data.patientNo || `DSH-${docSnap.id.slice(0, 6)}`,
          fullName: data.fullName || "",
          age: data.age || "",
          dob: data.dob,
          gender: data.gender || "Female",
          phone: data.phone || "",
          email: data.email,
          address: data.address || "",
          chiefComplaints: data.chiefComplaints || "",
          pastMedicalHistory: data.pastMedicalHistory,
          allergies: data.allergies,
          handwrittenNote: data.handwrittenNote || undefined,
          handwrittenStrokes: data.handwrittenStrokes || undefined,
          extraFreeformNotes: data.extraFreeformNotes || undefined,
          noteHistory: Array.isArray(data.noteHistory) ? data.noteHistory : undefined,
          visitDate: data.visitDate || "",
          diagnosis: data.diagnosis || "",
          prescription: data.prescription || "",
          nextFollowUpDate: data.nextFollowUpDate,
          totalVisits: data.totalVisits || 1,
          visitHistory: data.visitHistory || [],
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
      });

      const firestore = db;
      const sequenceFixes = findOutOfSequencePatientUpdates(patients);
      if (sequenceFixes.length > 0 && firestore) {
        const fixMap = new Map(sequenceFixes.map((u) => [u.id, u.patientNo]));
        await Promise.all(
          sequenceFixes.map((u) =>
            updateDoc(doc(firestore, FIRESTORE_COLLECTION, u.id), {
              patientNo: u.patientNo,
            }).catch((err) => {
              console.warn(`Failed to update patientNo for ${u.id}:`, err);
            })
          )
        );
        for (const p of patients) {
          const nextNo = fixMap.get(p.id);
          if (nextNo) p.patientNo = nextNo;
        }
      }

      return { patients, source: "firestore" };
    } catch (err: unknown) {
      firestoreError = err instanceof Error ? err.message : String(err);
      console.warn("Firestore read failed, falling back to local API:", firestoreError);
    }
  }

  // Fallback to local API
  const res = await fetch("/api/admin/patients", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load patients (${res.status})`);
  }
  const json = await res.json();
  return {
    patients: json.patients || [],
    source: "local-api",
    firestoreError,
  };
}

// 2. Add New Patient
export async function createPatient(formData: PatientFormData): Promise<{
  patient: PatientRecord;
  source: "firestore" | "local-api";
}> {
  const nowIso = new Date().toISOString();
  const visitDate = formData.visitDate || nowIso.slice(0, 10);

  if (isFirebaseConfigured() && db) {
    try {
      const year = new Date().getFullYear();
      const existingSnapshot = await getDocs(collection(db, FIRESTORE_COLLECTION));
      const existingNos: Array<Pick<PatientRecord, "patientNo">> = [];
      existingSnapshot.forEach((d) => {
        const raw = d.data();
        existingNos.push({ patientNo: raw.patientNo || "" });
      });
      const patientNo = generateNextPatientNo(existingNos, year);

      const initialVisit: ClinicalVisit = {
        visitId: `v_${Date.now()}`,
        visitDate,
        chiefComplaints: formData.chiefComplaints,
        diagnosis: formData.diagnosis,
        prescription: formData.prescription,
        notes: formData.visitNotes || "",
        handwrittenNote: formData.handwrittenNote || "",
        handwrittenStrokes: formData.handwrittenStrokes || "",
        extraFreeformNotes: formData.extraFreeformNotes || {},
        nextFollowUpDate: formData.nextFollowUpDate || "",
        recordedAt: nowIso,
      };

      const docData = {
        patientNo,
        fullName: formData.fullName.trim(),
        age: formData.age,
        dob: formData.dob || "",
        gender: formData.gender,
        phone: formData.phone.trim(),
        email: formData.email ? formData.email.trim() : "",
        address: formData.address ? formData.address.trim() : "",
        chiefComplaints: formData.chiefComplaints.trim(),
        pastMedicalHistory: formData.pastMedicalHistory ? formData.pastMedicalHistory.trim() : "",
        allergies: formData.allergies ? formData.allergies.trim() : "",
        handwrittenNote: formData.handwrittenNote || "",
        handwrittenStrokes: formData.handwrittenStrokes || "",
        extraFreeformNotes: formData.extraFreeformNotes || {},
        noteHistory: buildInitialNoteHistory({
          visitDate,
          createdAt: nowIso,
          chiefComplaints: formData.chiefComplaints.trim(),
          diagnosis: formData.diagnosis.trim(),
          prescription: formData.prescription.trim(),
          handwrittenNote: formData.handwrittenNote || undefined,
          handwrittenStrokes: formData.handwrittenStrokes || undefined,
        }),
        visitDate,
        diagnosis: formData.diagnosis.trim(),
        prescription: formData.prescription.trim(),
        nextFollowUpDate: formData.nextFollowUpDate || "",
        totalVisits: 1,
        visitHistory: [initialVisit],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const docRef = await addDoc(collection(db, FIRESTORE_COLLECTION), docData);

      const created: PatientRecord = {
        id: docRef.id,
        ...docData,
      };

      return { patient: created, source: "firestore" };
    } catch (firestoreErr) {
      console.warn("Firestore create failed, falling back to local API:", firestoreErr);
    }
  }

  // API Fallback
  const res = await fetch("/api/admin/patients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formData),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to create patient");
  }

  const json = await res.json();
  return { patient: json.patient, source: "local-api" };
}

// 3. Update Existing Patient Record
export async function updatePatient(
  id: string,
  data: Partial<PatientRecord> & { isRevisit?: boolean; visitNotes?: string }
): Promise<{ patient: PatientRecord; source: "firestore" | "local-api" }> {
  const nowIso = new Date().toISOString();

  if (isFirebaseConfigured() && db) {
    try {
      const docRef = doc(db, FIRESTORE_COLLECTION, id);
      const snap = await getDoc(docRef);
      const { isRevisit, ...restData } = data;

      if (snap.exists()) {
        const raw = snap.data();
        const existing: PatientRecord = {
          id: snap.id,
          patientNo: raw.patientNo || `DSH-${snap.id.slice(0, 6)}`,
          fullName: raw.fullName || "",
          age: raw.age || "",
          dob: raw.dob,
          gender: raw.gender || "Female",
          phone: raw.phone || "",
          email: raw.email,
          address: raw.address || "",
          chiefComplaints: raw.chiefComplaints || "",
          pastMedicalHistory: raw.pastMedicalHistory,
          allergies: raw.allergies,
          handwrittenNote: raw.handwrittenNote || undefined,
          handwrittenStrokes: raw.handwrittenStrokes || undefined,
          extraFreeformNotes: raw.extraFreeformNotes || undefined,
          noteHistory: Array.isArray(raw.noteHistory) ? raw.noteHistory : undefined,
          visitDate: raw.visitDate || "",
          diagnosis: raw.diagnosis || "",
          prescription: raw.prescription || "",
          nextFollowUpDate: raw.nextFollowUpDate,
          totalVisits: raw.totalVisits || 1,
          visitHistory: Array.isArray(raw.visitHistory) ? raw.visitHistory : [],
          createdAt: raw.createdAt || nowIso,
          updatedAt: raw.updatedAt || nowIso,
        };

        const merged = mergePatientUpdateWithHistory(
          existing,
          restData,
          Boolean(isRevisit),
          nowIso
        );

        const updatePayload = stripUndefinedDeep({
          ...merged,
          handwrittenNote: merged.handwrittenNote || "",
          handwrittenStrokes: merged.handwrittenStrokes || "",
          extraFreeformNotes: merged.extraFreeformNotes || {},
        }) as Record<string, unknown>;
        delete updatePayload.id;

        await updateDoc(docRef, updatePayload);
        return { patient: merged, source: "firestore" };
      }

      const updatePayload = stripUndefinedDeep({
        ...restData,
        updatedAt: nowIso,
      }) as Record<string, unknown>;
      delete updatePayload.id;
      await updateDoc(docRef, updatePayload);

      return {
        patient: { id, ...restData } as PatientRecord,
        source: "firestore",
      };
    } catch (firestoreErr) {
      console.warn("Firestore update failed, falling back to local API:", firestoreErr);
    }
  }

  // Fallback to API
  const res = await fetch("/api/admin/patients", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...data }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update patient");
  }

  const json = await res.json();
  return { patient: json.patient, source: "local-api" };
}

// 4. Delete Patient Record
export async function deletePatient(id: string): Promise<void> {
  if (isFirebaseConfigured() && db) {
    try {
      await deleteDoc(doc(db, FIRESTORE_COLLECTION, id));
      return;
    } catch (firestoreErr) {
      console.warn("Firestore delete failed, falling back to local API:", firestoreErr);
    }
  }

  const res = await fetch(`/api/admin/patients?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to delete patient");
  }
}

// 5. Sync/Upload local patient records into Firestore
export async function uploadRecordsToFirestore(
  records: PatientRecord[]
): Promise<{ count: number }> {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase Firestore is not yet configured with valid credentials.");
  }

  let count = 0;
  for (const record of records) {
    const recordData = { ...record };
    delete (recordData as { id?: string }).id;
    await addDoc(collection(db, FIRESTORE_COLLECTION), {
      ...recordData,
      syncedAt: new Date().toISOString(),
    });
    count++;
  }

  return { count };
}
