import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import {
  analyzeClipboard,
  getRemedyProfile,
  getRepertoryInitData,
  getRubricChildren,
  searchMateriaMedica,
  searchRubrics,
} from "@/lib/repertory-engine";
import type { RepertoryAnalysisStrategy } from "@/lib/repertory-types";

async function requireAdminSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  return !!session;
}

export async function GET(req: NextRequest) {
  try {
    if (!(await requireAdminSession())) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const action = sp.get("action") || "init";

    if (action === "init") {
      const data = getRepertoryInitData();
      return NextResponse.json({ ok: true, ...data });
    }

    if (action === "children") {
      const chapterId = Number(sp.get("chapterId") || 0) || undefined;
      const motherId = Number(sp.get("motherId") || 0) || undefined;
      const offset = Number(sp.get("offset") || 0) || 0;
      const limit = Number(sp.get("limit") || 100) || 100;
      const data = getRubricChildren({ chapterId, motherId, offset, limit });
      return NextResponse.json({ ok: true, ...data });
    }

    if (action === "search") {
      const q = (sp.get("q") || "").trim();
      const terms = sp
        .getAll("term")
        .map((t) => t.trim())
        .filter(Boolean);
      const matchMode = sp.get("matchMode") === "and" ? "and" : "or";
      const mode = sp.get("mode") || "rubric";
      if (mode === "mm") {
        const mmQuery = terms.length > 0 ? [q, ...terms].filter(Boolean).join(" ") : q;
        const hits = searchMateriaMedica(mmQuery, 50);
        return NextResponse.json({ ok: true, mode: "mm", items: hits });
      }

      const chapterId = Number(sp.get("chapterId") || 0) || undefined;
      const remedyId = Number(sp.get("remedyId") || 0) || undefined;
      const rawGrade = Number(sp.get("minGrade") || 1);
      const minGrade = rawGrade === 3 ? 3 : rawGrade === 2 ? 2 : 1;
      const allQueries = [...terms, ...(q ? [q] : [])];
      const data = searchRubrics({
        q,
        queries: allQueries.length > 0 ? allQueries : undefined,
        matchMode,
        chapterId,
        remedyId,
        minGrade,
        limit: allQueries.length > 1 ? 120 : 80,
      });
      return NextResponse.json({ ok: true, mode: "rubric", ...data });
    }

    if (action === "remedy") {
      const remedyId = Number(sp.get("remedyId") || 0) || undefined;
      const abbrev = sp.get("abbrev") || undefined;
      const profile = getRemedyProfile({ remedyId, abbrev });
      if (!profile) {
        return NextResponse.json(
          { ok: false, error: "Remedy not found" },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true, ...profile });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported repertory action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[repertory GET] error:", error);
    return NextResponse.json(
      { ok: false, error: "Repertory engine error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await requireAdminSession())) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      items?: Array<{
        rubricId?: unknown;
        weight?: unknown;
        eliminating?: unknown;
      }>;
      strategy?: unknown;
      minCovered?: unknown;
      limit?: unknown;
    };

    const items = Array.isArray(body.items)
      ? body.items
          .map((it) => ({
            rubricId: Number(it?.rubricId),
            weight: Number(it?.weight) || 1,
            eliminating: Boolean(it?.eliminating),
          }))
          .filter((it) => Number.isFinite(it.rubricId) && it.rubricId > 0)
      : [];

    const validStrategies: RepertoryAnalysisStrategy[] = [
      "totality",
      "intensity",
      "smallRemedies",
      "prominence",
    ];
    const strategy = validStrategies.includes(
      body.strategy as RepertoryAnalysisStrategy
    )
      ? (body.strategy as RepertoryAnalysisStrategy)
      : "totality";

    const minCovered = Math.max(1, Number(body.minCovered) || 1);
    const limit = Math.min(100, Math.max(10, Number(body.limit) || 45));

    const analysis = analyzeClipboard({
      items,
      strategy,
      minCovered,
      limit,
    });

    return NextResponse.json({ ok: true, ...analysis });
  } catch (error) {
    console.error("[repertory POST] error:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to analyze repertory clipboard" },
      { status: 500 }
    );
  }
}
