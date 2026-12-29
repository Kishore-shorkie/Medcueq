import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireStaffRole } from "@/lib/requireAuth";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/staff
 * Returns staff login accounts (no secrets) so the Admin panel displays real emails from PostgreSQL.
 */
export async function GET(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;

  try {
    const accounts = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        doctorId: true,
      },
      orderBy: { email: "asc" },
    });
    return NextResponse.json(
      { accounts },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not load staff accounts.",
        code: "INTERNAL_ERROR",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * POST /api/admin/staff
 * Creates a real Better Auth staff login (doctor/receptionist/admin) in PostgreSQL.
 */
export async function POST(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;

  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password.trim() : "";
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const doctorId = typeof body?.doctorId === "string" ? body.doctorId.trim() : null;
    const role =
      body?.role === "admin" || body?.role === "receptionist" || body?.role === "doctor"
        ? body.role
        : "doctor";

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "A valid email address is required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role, doctorId, ...(name ? { name } : {}) },
      });
      return NextResponse.json(
        { id: existing.id, email, role, doctorId },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const res = await auth.api.signUpEmail({
      body: {
        name: name || email.split("@")[0],
        email,
        password,
      },
    });

    if (res?.user?.id) {
      await prisma.user.update({
        where: { id: res.user.id },
        data: { role, doctorId },
      });
    }

    return NextResponse.json(
      { id: res?.user?.id, email, role, doctorId },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not create staff login.",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * PATCH /api/admin/staff
 * Resets a staff member's password in PostgreSQL (hashed via Better Auth context).
 */
export async function PATCH(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;

  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password.trim() : "";

    if (!email || password.length < 8) {
      return NextResponse.json(
        { error: "Valid email and password (min 8 chars) are required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json(
        { error: "No login account found for that email.", code: "NOT_FOUND" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const ctx = await auth.$context;
    const hashedPassword = await ctx.password.hash(password);

    await prisma.account.updateMany({
      where: { userId: user.id, providerId: "credential" },
      data: { password: hashedPassword },
    });

    // Invalidate existing sessions so the old password stops working immediately
    await prisma.session.deleteMany({ where: { userId: user.id } });

    return NextResponse.json(
      { ok: true, email },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not reset password.",
        code: "INTERNAL_ERROR",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
