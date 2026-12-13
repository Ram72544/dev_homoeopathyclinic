import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import {
  auditSecurityEvent,
  checkRateLimitAsync,
  getClientIp,
  timingSafeEqualStrings,
} from "@/lib/security";
import { logger } from "@/lib/logger";

const DATA_DIR = path.join(process.cwd(), "data");
const ENQUIRIES_FILE = path.join(DATA_DIR, "enquiries.json");

let isDataDirEnsured = false;
let writeQueue: Promise<unknown> = Promise.resolve();

type EnquiryRecord = {
  name: string;
  phone: string;
  message: string;
  patientNo: string;
  date: string;
  createdAt: string;
};

const NAME_RE = /^[A-Za-z\s'-]+$/;
const PHONE_RE = /^\d{10}$/;
const MAX_MESSAGE_WORDS = 300;
const MAX_MESSAGE_CHARS = 2000;
const MAX_ENQUIRY_RECORDS = 5000;

function toIndiaDate(date = new Date()): string {
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

async function readRecords(): Promise<EnquiryRecord[]> {
  try {
    const raw = await fs.readFile(ENQUIRIES_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Malformed records file");
    return parsed as EnquiryRecord[];
  } catch (error) {
    if (isENOENT(error)) return [];
    throw error;
  }
}

function isENOENT(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const job = writeQueue.then(() => fn());
  writeQueue = job.catch(() => undefined);
  return job;
}

function countWords(text: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char !== " " && char !== "\t" && char !== "\n" && char !== "\r") {
      if (!inWord) {
        count++;
        inWord = true;
      }
    } else {
      inWord = false;
    }
  }
  return count;
}

class ValidationError extends Error {}

function validateBody(body: unknown): {
  name: string;
  phone: string;
  message: string;
} {
  if (typeof body !== "object" || body === null) {
    throw new ValidationError("Invalid request body");
  }
  const { name, phone, message } = body as Record<string, unknown>;
  if (
    typeof name !== "string" ||
    typeof phone !== "string" ||
    typeof message !== "string"
  ) {
    throw new ValidationError("Missing or invalid fields");
  }

  const trimmedName = name.trim();
  const trimmedPhone = phone.trim();
  const trimmedMessage = message.trim();

  if (!trimmedName || !NAME_RE.test(trimmedName) || trimmedName.length > 30) {
    throw new ValidationError("Invalid name");
  }
  if (!PHONE_RE.test(trimmedPhone)) {
    throw new ValidationError("Invalid phone");
  }
  if (
    !trimmedMessage ||
    trimmedMessage.length > MAX_MESSAGE_CHARS ||
    countWords(trimmedMessage) > MAX_MESSAGE_WORDS
  ) {
    throw new ValidationError("Invalid message");
  }

  return { name: trimmedName, phone: trimmedPhone, message: trimmedMessage };
}

function generatePatientNo(records: EnquiryRecord[], dateKey: string): string {
  let count = 1;
  for (let i = 0; i < records.length; i++) {
    if (records[i].date === dateKey) {
      count++;
    }
  }
  return `OPD${String(count).padStart(4, "0")}`;
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimitAsync(`enquiry:${ip}`, 6, 15 * 60 * 1000);
    if (!rate.allowed) {
      auditSecurityEvent("RATE_LIMIT_TRIGGERED", { route: "/api/enquiry", ip });
      return NextResponse.json(
        { ok: false, error: "Too many enquiry requests. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const { name, phone, message } = validateBody(body);

    const now = new Date();
    const date = toIndiaDate(now);

    const record = await withLock(async () => {
      if (!isDataDirEnsured) {
        await fs.mkdir(DATA_DIR, { recursive: true });
        isDataDirEnsured = true;
      }
      const records = await readRecords();
      const patientNo = generatePatientNo(records, date);
      const newRecord: EnquiryRecord = {
        name,
        phone,
        message,
        patientNo,
        date,
        createdAt: now.toISOString(),
      };
      records.push(newRecord);
      const bounded =
        records.length > MAX_ENQUIRY_RECORDS
          ? records.slice(-MAX_ENQUIRY_RECORDS)
          : records;
      await fs.writeFile(ENQUIRIES_FILE, JSON.stringify(bounded, null, 2));
      return newRecord;
    });

    return NextResponse.json({ ok: true, record });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 400 }
      );
    }
    logger.error("Failed to save enquiry", "enquiry", error);
    return NextResponse.json(
      { ok: false, error: "Unable to process enquiry right now" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const secret = process.env.ENQUIRY_SECRET?.trim();
    if (!secret) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const auth = request.headers.get("authorization") || "";
    const provided = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!provided || !timingSafeEqualStrings(provided, secret)) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const records = await readRecords();
    const byDay: Record<string, number> = {};
    for (const record of records) {
      const key = record.createdAt?.slice(0, 10) ?? "unknown";
      byDay[key] = (byDay[key] || 0) + 1;
    }

    return NextResponse.json({ total: records.length, byDay });
  } catch (error) {
    logger.error("Failed to read enquiry stats", "enquiry", error);
    return NextResponse.json(
      { ok: false, error: "Server error" },
      { status: 500 }
    );
  }
}
