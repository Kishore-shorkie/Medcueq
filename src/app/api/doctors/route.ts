import { NextResponse } from "next/server";
import { addDoctor, updateDoctorAvatar, updateDoctorStatus } from "@/lib/db";
import { requireStaffRole } from "@/lib/requireAuth";
import type { DoctorStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;
  try {
    const body = await req.json();
    if (!body?.name || !body?.departmentId || !body?.cabin) {
      return NextResponse.json(
        { error: "Doctor name, department, and cabin are required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const id = await addDoctor({
      name: body.name,
      specialty: body.specialty,
      departmentId: body.departmentId,
      cabin: body.cabin,
      prefix: typeof body.prefix === "string" ? body.prefix : undefined,
      avgConsultMin: body.avgConsultMin,
    });
    return NextResponse.json(
      { id },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not add doctor",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(req: Request) {
  const authResult = await requireStaffRole(req, ["admin", "doctor"]);
  if (authResult.response) return authResult.response;
  try {
    const body = await req.json();
    const doctorId = typeof body?.doctorId === "string" ? body.doctorId : "";
    if (!doctorId) {
      return NextResponse.json(
        { error: "Valid doctorId is required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      authResult.staff.role === "doctor" &&
      authResult.staff.doctorId &&
      authResult.staff.doctorId !== doctorId
    ) {
      return NextResponse.json(
        { error: "Doctors can only update their own profile.", code: "FORBIDDEN" },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (Object.prototype.hasOwnProperty.call(body, "avatarUrl")) {
      const rawAvatar = body.avatarUrl;
      const isValidAvatar =
        rawAvatar === null ||
        (typeof rawAvatar === "string" &&
          rawAvatar.length <= 600_000 &&
          /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(rawAvatar));
      if (!isValidAvatar) {
        return NextResponse.json(
          { error: "Invalid profile image format or size.", code: "VALIDATION_ERROR" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      await updateDoctorAvatar(doctorId, rawAvatar);
    }

    if (Object.prototype.hasOwnProperty.call(body, "status")) {
      const status = body.status as DoctorStatus;
      if (!["active", "break", "offline"].includes(status)) {
        return NextResponse.json(
          { error: "Valid status is required.", code: "VALIDATION_ERROR" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      await updateDoctorStatus(doctorId, status);
    }

    if (
      !Object.prototype.hasOwnProperty.call(body, "avatarUrl") &&
      !Object.prototype.hasOwnProperty.call(body, "status")
    ) {
      return NextResponse.json(
        { error: "Provide status or avatarUrl to update.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not update doctor",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
