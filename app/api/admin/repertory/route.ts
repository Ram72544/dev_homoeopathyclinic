import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import {
  ADMIN_NO_STORE_HEADERS,
  auditSecurityEvent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { logger } from "@/lib/logger";
import {
  analyzeClipboard,
  compareRemedies,
  getRemedyProfile,
  getRepertoryInitData,
  getRubricChildren,
  searchMateriaMedica,
  searchPhilosophy,
  searchRubrics,
} from "@vitalis/lib/repertory-engine";
import type { RepertoryAnalysisStrategy } from "@vitalis/lib/repertory-types";

const clipboardPostSchema = z.object({
  items: z
    .array(
      z.object({
        rubricId: z.coerce.number().int().positive().max(5_000_000),
        weight: z.coerce.number().finite().min(0.1).max(20).optional().default(1),
        eliminating: z.boolean().optional().default(false),
      })
    )
    .max(150)
    .optional()
    .default([]),
  strategy: z
    .enum(["totality", "intensity", "smallRemedies", "prominence"])
    .optional()
    .default("totality"),
  minCovered: z.coerce.number().int().min(1).max(150).optional().default(1),
  limit: z.coerce.number().int().min(10).max(100).optional().default(45),
  kingdom: z.enum(["Plant", "Mineral", "Animal", "Nosode", "Sarcode", "Imponderabilia", "Fungi"]).optional(),
  family: z.string().trim().max(120).optional(),
  periodicRow: z.coerce.number().int().min(1).max(7).optional(),
  thermal: z.enum(["Hot", "Chilly", "Ambithermal"]).optional(),
  miasm: z.enum(["Psora", "Sycosis", "Syphilis", "Tubercular"]).optional(),
});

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
        route: "/api/admin/repertory",
        method: "GET",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const sp = req.nextUrl.searchParams;
    const action = sp.get("action") || "init";

    // Any external source-probing params (?book=, ?source=, ?repertoryId=, ?tree=) are intentionally ignored.
    if (action === "init") {
      const data = getRepertoryInitData();
      return NextResponse.json(
        { ok: true, ...data },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (action === "children") {
      const chapterId = Number(sp.get("chapterId") || 0) || undefined;
      const motherId = Number(sp.get("motherId") || 0) || undefined;
      const offset = Math.min(100_000, Math.max(0, Number(sp.get("offset") || 0) || 0));
      const limit = Math.min(200, Math.max(1, Number(sp.get("limit") || 100) || 100));
      const data = getRubricChildren({ chapterId, motherId, offset, limit });
      return NextResponse.json(
        { ok: true, ...data },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (action === "search") {
      const q = (sp.get("q") || "").trim().slice(0, 120);
      const terms = sp
        .getAll("term")
        .slice(0, 12)
        .map((t) => t.trim().slice(0, 80))
        .filter(Boolean);
      const matchMode = sp.get("matchMode") === "and" ? "and" : "or";
      const mode = sp.get("mode") || "rubric";

      if (mode === "philosophy") {
        const hits = searchPhilosophy(q, 45);
        return NextResponse.json(
          { ok: true, mode: "philosophy", items: hits },
          { headers: ADMIN_NO_STORE_HEADERS }
        );
      }
      if (mode === "mm") {
        const mmQuery = (
          terms.length > 0 ? [q, ...terms].filter(Boolean).join(" ") : q
        ).slice(0, 160);
        const hits = searchMateriaMedica(mmQuery, 60);
        return NextResponse.json(
          { ok: true, mode: "mm", items: hits },
          { headers: ADMIN_NO_STORE_HEADERS }
        );
      }

      const chapterId = Number(sp.get("chapterId") || 0) || undefined;
      const remedyId = Number(sp.get("remedyId") || 0) || undefined;
      const rawGrade = Number(sp.get("minGrade") || 1);
      const minGrade = rawGrade === 3 ? 3 : rawGrade === 2 ? 2 : 1;
      const allQueries = [...terms, ...(q ? [q] : [])].slice(0, 12);
      const data = searchRubrics({
        q,
        queries: allQueries.length > 0 ? allQueries : undefined,
        matchMode,
        chapterId,
        remedyId,
        minGrade,
        limit: allQueries.length > 1 ? 120 : 80,
      });
      return NextResponse.json(
        { ok: true, mode: "rubric", ...data },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (action === "compare") {
      const ids = (sp.get("ids") || "")
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
        .slice(0, 3);
      const rubrics = (sp.get("rubrics") || "")
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
        .slice(0, 150);
      const diff = compareRemedies(ids, rubrics);
      return NextResponse.json(
        { ok: true, items: diff },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (action === "remedy") {
      const remedyId = Number(sp.get("remedyId") || 0) || undefined;
      const abbrev = (sp.get("abbrev") || "").slice(0, 40) || undefined;
      const profile = getRemedyProfile({ remedyId, abbrev });
      if (!profile) {
        return NextResponse.json(
          { ok: false, error: "Remedy not found" },
          { status: 404, headers: ADMIN_NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { ok: true, ...profile },
        { headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported repertory action" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Repertory GET failed", "repertory", error);
    return NextResponse.json(
      { ok: false, error: "Repertory engine error" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  try {
    if (!verifySameOrigin(req)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/repertory",
        method: "POST",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!(await requireAdminSession())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/repertory",
        method: "POST",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = clipboardPostSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid repertory clipboard payload" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const analysis = analyzeClipboard({
      items: parsed.data.items,
      strategy: parsed.data.strategy as RepertoryAnalysisStrategy,
      minCovered: parsed.data.minCovered,
      limit: parsed.data.limit,
      kingdom: parsed.data.kingdom,
      family: parsed.data.family,
      periodicRow: parsed.data.periodicRow,
      thermal: parsed.data.thermal,
      miasm: parsed.data.miasm,
    });

    return NextResponse.json(
      { ok: true, ...analysis },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Repertory POST failed", "repertory", error);
    return NextResponse.json(
      { ok: false, error: "Failed to analyze repertory clipboard" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}
