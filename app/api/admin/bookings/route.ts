import { NextResponse } from "next/server";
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
  deleteBookingRequest,
  listBookingRequests,
  updateBookingStatus,
} from "@/lib/booking-store";

const patchBookingSchema = z.object({
  referenceId: z.string().trim().regex(/^REQ-[A-Z0-9]{4,16}$/),
  status: z.enum(["pending", "confirmed", "archived"]),
});

async function isAuthorized(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;
  return (await verifySessionToken(token)) !== null;
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  try {
    if (!(await isAuthorized())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/bookings",
        method: "GET",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const bookings = await listBookingRequests();
    return NextResponse.json(
      { ok: true, bookings },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to load consultation bookings", "admin-bookings", error);
    return NextResponse.json(
      { ok: false, error: "Failed to load consultation bookings" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: Request) {
  const ip = getClientIp(request);
  try {
    if (!verifySameOrigin(request)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/bookings",
        method: "PATCH",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!(await isAuthorized())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/bookings",
        method: "PATCH",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = patchBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid booking status update" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const updated = await updateBookingStatus(
      parsed.data.referenceId,
      parsed.data.status
    );
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Booking request not found" },
        { status: 404, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    auditSecurityEvent("BOOKING_STATUS_UPDATED", {
      ip,
      referenceId: parsed.data.referenceId,
      status: parsed.data.status,
    });

    return NextResponse.json(
      { ok: true },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to update booking", "admin-bookings", error);
    return NextResponse.json(
      { ok: false, error: "Failed to update booking" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  const ip = getClientIp(request);
  try {
    if (!verifySameOrigin(request)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/bookings",
        method: "DELETE",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    if (!(await isAuthorized())) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/bookings",
        method: "DELETE",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const { searchParams } = new URL(request.url);
    const referenceId = searchParams.get("referenceId")?.trim() || "";
    if (!/^REQ-[A-Z0-9]{4,16}$/.test(referenceId)) {
      return NextResponse.json(
        { ok: false, error: "Valid referenceId required" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const deleted = await deleteBookingRequest(referenceId);
    if (!deleted) {
      return NextResponse.json(
        { ok: false, error: "Booking request not found" },
        { status: 404, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    auditSecurityEvent("BOOKING_DELETED", {
      ip,
      referenceId,
    });

    return NextResponse.json(
      { ok: true },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Failed to delete booking", "admin-bookings", error);
    return NextResponse.json(
      { ok: false, error: "Failed to delete booking" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}
