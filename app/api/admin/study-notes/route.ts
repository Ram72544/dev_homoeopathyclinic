import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import type { StudyBookState } from "@/lib/study-books";

const COLLECTION = "studyNotes";
const BOOK_ID_RE = /^[a-zA-Z0-9_-]{2,80}$/;

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionToken(token);
    if (!session) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const bookId = req.nextUrl.searchParams.get("bookId")?.trim() || "";
    if (!BOOK_ID_RE.test(bookId)) {
      return NextResponse.json({ ok: false, error: "Invalid bookId" }, { status: 400 });
    }

    if (!isFirebaseConfigured() || !db) {
      return NextResponse.json({ ok: true, source: "local", data: null });
    }

    const snap = await getDoc(doc(db, COLLECTION, bookId));
    if (!snap.exists()) {
      return NextResponse.json({ ok: true, source: "firestore", data: null });
    }

    return NextResponse.json({
      ok: true,
      source: "firestore",
      data: snap.data() as StudyBookState,
    });
  } catch {
    return NextResponse.json({ ok: true, source: "local", data: null });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionToken(token);
    if (!session) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      bookId?: string;
      state?: StudyBookState;
    };

    const bookId = typeof body.bookId === "string" ? body.bookId.trim() : "";
    if (!BOOK_ID_RE.test(bookId) || !body.state || typeof body.state !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid study state payload" },
        { status: 400 }
      );
    }

    const s = body.state;
    const payload: StudyBookState = {
      bookId,
      lastPage:
        typeof s.lastPage === "number" && Number.isFinite(s.lastPage)
          ? Math.max(1, Math.floor(s.lastPage))
          : 1,
      bookmarks: Array.isArray(s.bookmarks)
        ? s.bookmarks.filter((n): n is number => typeof n === "number" && Number.isFinite(n))
        : [],
      highlights: Array.isArray(s.highlights) ? s.highlights : [],
      strokes: Array.isArray(s.strokes) ? s.strokes : [],
      pageNotes:
        s.pageNotes && typeof s.pageNotes === "object" && !Array.isArray(s.pageNotes)
          ? s.pageNotes
          : {},
      updatedAt: new Date().toISOString(),
    };

    if (!isFirebaseConfigured() || !db) {
      return NextResponse.json({ ok: true, source: "local", savedAt: payload.updatedAt });
    }

    await setDoc(doc(db, COLLECTION, bookId), payload, { merge: true });
    return NextResponse.json({
      ok: true,
      source: "firestore",
      savedAt: payload.updatedAt,
    });
  } catch {
    return NextResponse.json({ ok: true, source: "local" });
  }
}
