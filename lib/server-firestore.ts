import crypto from "node:crypto";
import fs from "node:fs";
import type { PatientRecord } from "@/lib/patient-types";
import type { StudyBookState } from "@vitalis/lib/study-books";
import { decryptPatientRecord, encryptPatientRecord } from "@/lib/field-crypto";

interface ServiceAccountCreds {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

let cachedCreds: ServiceAccountCreds | null | undefined;
let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function getServiceAccountCreds(): ServiceAccountCreds | null {
  if (cachedCreds !== undefined) return cachedCreds;

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "";
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        cachedCreds = {
          projectId: parsed.project_id || projectId,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
        return cachedCreds;
      }
    } catch {
      // Invalid service account JSON
    }
  }

  const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (gacPath && fs.existsSync(gacPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(gacPath, "utf8")) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        cachedCreds = {
          projectId: parsed.project_id || projectId,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
        return cachedCreds;
      }
    } catch {
      // Invalid credentials file
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (projectId && clientEmail && privateKey) {
    cachedCreds = { projectId, clientEmail, privateKey };
    return cachedCreds;
  }

  cachedCreds = null;
  return null;
}

export function isServerFirestoreConfigured(): boolean {
  return getServiceAccountCreds() !== null;
}

async function getAccessToken(): Promise<{ token: string; projectId: string } | null> {
  const creds = getServiceAccountCreds();
  if (!creds) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessToken.expiresAt - 60 > nowSec) {
    return { token: cachedAccessToken.token, projectId: creds.projectId };
  }

  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" })
  ).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    })
  ).toString("base64url");

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(creds.privateKey, "base64url");
  const jwt = `${header}.${claims}.${signature}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!resp.ok) {
    throw new Error(`Google OAuth token exchange failed (${resp.status})`);
  }

  const tokenData = (await resp.json()) as {
    access_token: string;
    expires_in: number;
  };
  cachedAccessToken = {
    token: tokenData.access_token,
    expiresAt: nowSec + (tokenData.expires_in || 3600),
  };
  return { token: cachedAccessToken.token, projectId: creds.projectId };
}

type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFsValue) } };
  }
  if (typeof val === "object") {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(val: FsValue | undefined): unknown {
  if (!val) return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return val.doubleValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("nullValue" in val) return undefined;
  if ("arrayValue" in val) {
    return (val.arrayValue.values || []).map((item) => fromFsValue(item));
  }
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = fromFsValue(v);
    }
    return out;
  }
  return undefined;
}

function docToObject<T>(doc: { name: string; fields?: Record<string, FsValue> }): T & { id: string } {
  const id = doc.name.split("/").pop() || "";
  const raw = fromFsValue({ mapValue: { fields: doc.fields || {} } }) as Record<
    string,
    unknown
  >;
  return { ...raw, id } as T & { id: string };
}

function objectToFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k !== "id" && v !== undefined) {
      fields[k] = toFsValue(v);
    }
  }
  return fields;
}

async function fsRequest(
  pathSuffix: string,
  init: RequestInit = {}
): Promise<Response> {
  const auth = await getAccessToken();
  if (!auth) throw new Error("Server Firestore not configured");
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    auth.projectId
  )}/databases/(default)/documents`;
  return fetch(`${baseUrl}${pathSuffix}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${auth.token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(10000),
  });
}

export async function fsListPatients(): Promise<PatientRecord[]> {
  const out: PatientRecord[] = [];
  let pageToken = "";
  do {
    const qs = new URLSearchParams({ pageSize: "200" });
    if (pageToken) qs.set("pageToken", pageToken);
    const resp = await fsRequest(`/patients?${qs.toString()}`);
    if (!resp.ok) throw new Error(`Firestore list failed (${resp.status})`);
    const json = (await resp.json()) as {
      documents?: Array<{ name: string; fields?: Record<string, FsValue> }>;
      nextPageToken?: string;
    };
    for (const doc of json.documents || []) {
      out.push(decryptPatientRecord(docToObject<PatientRecord>(doc)));
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);
  return out;
}

export async function fsGetPatient(id: string): Promise<PatientRecord | null> {
  const resp = await fsRequest(`/patients/${encodeURIComponent(id)}`);
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`Firestore get failed (${resp.status})`);
  const doc = (await resp.json()) as {
    name: string;
    fields?: Record<string, FsValue>;
  };
  return decryptPatientRecord(docToObject<PatientRecord>(doc));
}

export async function fsSavePatient(record: PatientRecord): Promise<PatientRecord> {
  const encrypted = encryptPatientRecord(record);
  const fields = objectToFields(encrypted as unknown as Record<string, unknown>);
  const resp = await fsRequest(`/patients/${encodeURIComponent(record.id)}`, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) throw new Error(`Firestore save failed (${resp.status})`);
  return record;
}

export async function fsDeletePatient(id: string): Promise<boolean> {
  const existing = await fsGetPatient(id);
  if (!existing) return false;
  const resp = await fsRequest(`/patients/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!resp.ok) throw new Error(`Firestore delete failed (${resp.status})`);
  return true;
}

export async function fsGetStudyNote(bookId: string): Promise<StudyBookState | null> {
  const resp = await fsRequest(`/studyNotes/${encodeURIComponent(bookId)}`);
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`Firestore get studyNote failed (${resp.status})`);
  const doc = (await resp.json()) as {
    name: string;
    fields?: Record<string, FsValue>;
  };
  return docToObject<StudyBookState>(doc);
}

export async function fsSaveStudyNote(
  bookId: string,
  state: StudyBookState
): Promise<void> {
  const fields = objectToFields(state as unknown as Record<string, unknown>);
  const resp = await fsRequest(`/studyNotes/${encodeURIComponent(bookId)}`, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) throw new Error(`Firestore save studyNote failed (${resp.status})`);
}

export interface StoredBookingDoc {
  id: string;
  referenceId: string;
  name: string;
  phone: string;
  slot: string;
  concernLabel: string;
  notes: string;
  status: "pending" | "confirmed" | "archived";
  createdAt: string;
}

export async function fsListBookings(): Promise<StoredBookingDoc[]> {
  const out: StoredBookingDoc[] = [];
  let pageToken = "";
  do {
    const qs = new URLSearchParams({ pageSize: "200" });
    if (pageToken) qs.set("pageToken", pageToken);
    const resp = await fsRequest(`/consultationRequests?${qs.toString()}`);
    if (!resp.ok) throw new Error(`Firestore list bookings failed (${resp.status})`);
    const json = (await resp.json()) as {
      documents?: Array<{ name: string; fields?: Record<string, FsValue> }>;
      nextPageToken?: string;
    };
    for (const doc of json.documents || []) {
      out.push(docToObject<StoredBookingDoc>(doc));
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);
  return out;
}

export async function fsSaveBooking(doc: StoredBookingDoc): Promise<void> {
  const fields = objectToFields(doc as unknown as Record<string, unknown>);
  const resp = await fsRequest(
    `/consultationRequests/${encodeURIComponent(doc.referenceId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ fields }),
    }
  );
  if (!resp.ok) throw new Error(`Firestore save booking failed (${resp.status})`);
}

export async function fsUpdateBookingStatus(
  referenceId: string,
  status: "pending" | "confirmed" | "archived"
): Promise<boolean> {
  const resp = await fsRequest(
    `/consultationRequests/${encodeURIComponent(referenceId)}?updateMask.fieldPaths=status&currentDocument.exists=true`,
    {
      method: "PATCH",
      body: JSON.stringify({
        fields: { status: { stringValue: status } },
      }),
    }
  );
  if (resp.status === 404) return false;
  if (!resp.ok) throw new Error(`Firestore update booking failed (${resp.status})`);
  return true;
}

export async function fsDeleteBooking(referenceId: string): Promise<boolean> {
  const getResp = await fsRequest(
    `/consultationRequests/${encodeURIComponent(referenceId)}`
  );
  if (getResp.status === 404) return false;
  if (!getResp.ok) throw new Error(`Firestore get booking failed (${getResp.status})`);
  const resp = await fsRequest(
    `/consultationRequests/${encodeURIComponent(referenceId)}`,
    { method: "DELETE" }
  );
  if (!resp.ok) throw new Error(`Firestore delete booking failed (${resp.status})`);
  return true;
}
