import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import {
  ADMIN_NO_STORE_HEADERS,
  auditSecurityEvent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import {
  fsDeleteStudyNote,
  fsGetStudyNote,
  fsSaveStudyNote,
  isServerFirestoreConfigured,
} from "@/lib/server-firestore";
import { logger } from "@/lib/logger";
import type { StudyBookState } from "@vitalis/lib/study-books";

const BOOK_ID_RE = /^[a-zA-Z0-9_-]{2,80}$/;

async function requireAdminSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  return !!session;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  try {
    if (!(await requireAdminSession())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/study-notes",
        method: "GET",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const bookId = req.nextUrl.searchParams.get("bookId")?.trim() || "";
    if (!BOOK_ID_RE.test(bookId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid bookId" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!isServerFirestoreConfigured()) {
      return NextResponse.json(
        { ok: true, source: "local", data: null },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const data = await fsGetStudyNote(bookId);
    return NextResponse.json(
      { ok: true, source: "firestore", data },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Study notes GET failed", "study-notes", error);
    return NextResponse.json(
      { ok: false, error: "Failed to load study notes from cloud storage" },
      { status: 503, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}

export async function PUT(req: NextRequest) {
  const ip = getClientIp(req);
  try {
    if (!verifySameOrigin(req)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/study-notes",
        method: "PUT",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!(await requireAdminSession())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/study-notes",
        method: "PUT",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      bookId?: string;
      state?: StudyBookState;
    };

    const bookId = typeof body.bookId === "string" ? body.bookId.trim() : "";
    if (!BOOK_ID_RE.test(bookId) || !body.state || typeof body.state !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid study state payload" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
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
        ? s.bookmarks
            .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
            .slice(0, 500)
        : [],
      highlights: Array.isArray(s.highlights) ? s.highlights.slice(0, 1000) : [],
      strokes: Array.isArray(s.strokes) ? s.strokes.slice(0, 2000) : [],
      pageNotes:
        s.pageNotes && typeof s.pageNotes === "object" && !Array.isArray(s.pageNotes)
          ? s.pageNotes
          : {},
      updatedAt: new Date().toISOString(),
    };

    if (!isServerFirestoreConfigured()) {
      return NextResponse.json(
        { ok: true, source: "local", savedAt: payload.updatedAt },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    await fsSaveStudyNote(bookId, payload);
    return NextResponse.json(
      { ok: true, source: "firestore", savedAt: payload.updatedAt },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Study notes PUT failed", "study-notes", error);
    return NextResponse.json(
      { ok: false, error: "Failed to save study notes to cloud storage" },
      { status: 503, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const ip = getClientIp(req);
  try {
    if (!verifySameOrigin(req)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/study-notes",
        method: "DELETE",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!(await requireAdminSession())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/study-notes",
        method: "DELETE",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    let bookId = req.nextUrl.searchParams.get("bookId")?.trim() || "";
    if (!bookId) {
      const body = (await req.json().catch(() => ({}))) as { bookId?: string };
      bookId = typeof body.bookId === "string" ? body.bookId.trim() : "";
    }

    if (!BOOK_ID_RE.test(bookId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid bookId" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!isServerFirestoreConfigured()) {
      return NextResponse.json(
        { ok: true, source: "local", deleted: true },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const deleted = await fsDeleteStudyNote(bookId);
    return NextResponse.json(
      { ok: true, source: "firestore", deleted },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Study notes DELETE failed", "study-notes", error);
    return NextResponse.json(
      { ok: false, error: "Failed to delete study notes from cloud storage" },
      { status: 503, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}
