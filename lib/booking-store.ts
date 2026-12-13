import fs from "node:fs/promises";
import path from "node:path";
import { decryptField, encryptField } from "@/lib/field-crypto";
import {
  fsDeleteBooking,
  fsListBookings,
  fsSaveBooking,
  fsUpdateBookingStatus,
  isServerFirestoreConfigured,
  type StoredBookingDoc,
} from "@/lib/server-firestore";

export interface ConsultationBooking {
  referenceId: string;
  name: string;
  phone: string;
  slot: string;
  concernLabel: string;
  notes: string;
  status: "pending" | "confirmed" | "archived";
  createdAt: string;
}

const BOOKING_DIR = process.env.VERCEL
  ? path.join("/tmp", "clinic-data")
  : path.join(process.cwd(), "data");
const BOOKINGS_FILE = path.join(BOOKING_DIR, "booking-requests.json");
const MAX_LOCAL_BOOKINGS = 2000;

const BOOKING_LOCK_TIMEOUT_MS = 5000;
const MAX_BOOKING_LOCK_DEPTH = 50;

let bookingWriteQueue: Promise<unknown> = Promise.resolve();
let bookingLockDepth = 0;

function withBookingLock<T>(fn: () => Promise<T>): Promise<T> {
  if (bookingLockDepth >= MAX_BOOKING_LOCK_DEPTH) {
    return Promise.reject(new Error("Booking storage queue busy"));
  }
  bookingLockDepth += 1;

  const job = bookingWriteQueue.then(
    () =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error("Booking storage lock timed out"));
        }, BOOKING_LOCK_TIMEOUT_MS);

        fn()
          .then(resolve, reject)
          .finally(() => {
            clearTimeout(timer);
          });
      })
  );

  bookingWriteQueue = job
    .catch(() => undefined)
    .finally(() => {
      bookingLockDepth = Math.max(0, bookingLockDepth - 1);
    });

  return job;
}

function decryptBookingDoc(doc: StoredBookingDoc): ConsultationBooking {
  return {
    referenceId: doc.referenceId || doc.id,
    name: decryptField(doc.name || ""),
    phone: decryptField(doc.phone || ""),
    slot: doc.slot || "",
    concernLabel: doc.concernLabel || "General Health Consultation",
    notes: doc.notes ? decryptField(doc.notes) : "",
    status: doc.status === "confirmed" || doc.status === "archived" ? doc.status : "pending",
    createdAt: doc.createdAt || new Date().toISOString(),
  };
}

function encryptBookingDoc(b: ConsultationBooking): StoredBookingDoc {
  return {
    id: b.referenceId,
    referenceId: b.referenceId,
    name: encryptField(b.name),
    phone: encryptField(b.phone),
    slot: b.slot,
    concernLabel: b.concernLabel,
    notes: b.notes ? encryptField(b.notes) : "",
    status: b.status,
    createdAt: b.createdAt,
  };
}

async function readLocalBookings(): Promise<StoredBookingDoc[]> {
  try {
    const raw = await fs.readFile(BOOKINGS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredBookingDoc[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalBookings(list: StoredBookingDoc[]): Promise<void> {
  await fs.mkdir(BOOKING_DIR, { recursive: true });
  const bounded =
    list.length > MAX_LOCAL_BOOKINGS ? list.slice(-MAX_LOCAL_BOOKINGS) : list;
  await fs.writeFile(BOOKINGS_FILE, JSON.stringify(bounded, null, 2));
}

export async function createBookingRequest(
  input: Omit<ConsultationBooking, "status">
): Promise<ConsultationBooking> {
  const record: ConsultationBooking = {
    ...input,
    status: "pending",
  };
  const encrypted = encryptBookingDoc(record);

  if (isServerFirestoreConfigured()) {
    await fsSaveBooking(encrypted);
    return record;
  }

  await withBookingLock(async () => {
    const list = await readLocalBookings();
    list.push(encrypted);
    await writeLocalBookings(list);
  });

  return record;
}

export async function listBookingRequests(): Promise<ConsultationBooking[]> {
  const docs = isServerFirestoreConfigured()
    ? await fsListBookings()
    : await withBookingLock(readLocalBookings);

  const decrypted = docs.map(decryptBookingDoc);
  decrypted.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return decrypted;
}

export async function updateBookingStatus(
  referenceId: string,
  status: "pending" | "confirmed" | "archived"
): Promise<boolean> {
  if (isServerFirestoreConfigured()) {
    return fsUpdateBookingStatus(referenceId, status);
  }

  return withBookingLock(async () => {
    const list = await readLocalBookings();
    const idx = list.findIndex((d) => (d.referenceId || d.id) === referenceId);
    if (idx === -1) return false;
    list[idx].status = status;
    await writeLocalBookings(list);
    return true;
  });
}

export async function deleteBookingRequest(referenceId: string): Promise<boolean> {
  if (isServerFirestoreConfigured()) {
    return fsDeleteBooking(referenceId);
  }

  return withBookingLock(async () => {
    const list = await readLocalBookings();
    const filtered = list.filter((d) => (d.referenceId || d.id) !== referenceId);
    if (filtered.length === list.length) return false;
    await writeLocalBookings(filtered);
    return true;
  });
}
