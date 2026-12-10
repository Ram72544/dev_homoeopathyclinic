import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";
import { PatientRecord, PatientFormData, ClinicalVisit } from "./patient-types";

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
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const patientNo = `DSH-${year}-${randomSuffix}`;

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
      const updatePayload: Record<string, unknown> = {
        ...data,
        updatedAt: nowIso,
      };
      delete updatePayload.id;
      for (const key of Object.keys(updatePayload)) {
        if (updatePayload[key] === undefined) {
          delete updatePayload[key];
        }
      }
      if ("handwrittenNote" in data && !data.handwrittenNote) {
        updatePayload.handwrittenNote = "";
      }
      if ("handwrittenStrokes" in data && !data.handwrittenStrokes) {
        updatePayload.handwrittenStrokes = "";
      }
      if ("extraFreeformNotes" in data && !data.extraFreeformNotes) {
        updatePayload.extraFreeformNotes = {};
      }

      await updateDoc(docRef, updatePayload);

      return {
        patient: { id, ...data } as PatientRecord,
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
