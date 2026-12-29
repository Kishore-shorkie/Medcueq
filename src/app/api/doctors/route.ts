import { NextResponse } from "next/server";
import {
  addDoctor,
  deleteDoctor,
  updateDoctorAvatar,
  updateDoctorDetails,
  updateDoctorStatus,
} from "@/lib/db";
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
  const userRole = authResult.staff.role;
  const userDoctorId = authResult.staff.doctorId;

  try {
    const body = await req.json();
    const doctorId = typeof body?.doctorId === "string" ? body.doctorId : "";
    if (!doctorId) {
      return NextResponse.json(
        { error: "Valid doctorId is required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const hasAvatar = Object.prototype.hasOwnProperty.call(body, "avatarUrl");
    const hasStatus = Object.prototype.hasOwnProperty.call(body, "status");

    // Doctors can only update their own availability status or profile picture.
    if (userRole !== "admin") {
      if (userDoctorId && userDoctorId !== doctorId) {
        return NextResponse.json(
          { error: "Forbidden", code: "FORBIDDEN" },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (!hasAvatar && !hasStatus) {
        return NextResponse.json(
          { error: "Provide status or avatarUrl to update.", code: "VALIDATION_ERROR" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (hasAvatar) {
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
      if (hasStatus) {
        const status = body.status as DoctorStatus;
        if (!["active", "break", "offline"].includes(status)) {
          return NextResponse.json(
            { error: "Valid status is required.", code: "VALIDATION_ERROR" },
            { status: 400, headers: { "Cache-Control": "no-store" } }
          );
        }
        await updateDoctorStatus(doctorId, status);
      }
      return NextResponse.json(
        { ok: true },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (hasAvatar) {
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

    const hasDetails =
      hasStatus ||
      typeof body.cabin === "string" ||
      typeof body.name === "string" ||
      typeof body.specialty === "string" ||
      typeof body.departmentId === "string" ||
      body.prefix !== undefined ||
      body.avgConsultMin !== undefined;

    if (hasDetails) {
      await updateDoctorDetails(doctorId, {
        status: body.status as DoctorStatus | undefined,
        cabin: typeof body.cabin === "string" ? body.cabin : undefined,
        name: typeof body.name === "string" ? body.name : undefined,
        specialty: typeof body.specialty === "string" ? body.specialty : undefined,
        departmentId: typeof body.departmentId === "string" ? body.departmentId : undefined,
        prefix: body.prefix !== undefined ? body.prefix : undefined,
        avgConsultMin:
          body.avgConsultMin !== undefined ? Number(body.avgConsultMin) : undefined,
      });
    } else if (!hasAvatar) {
      return NextResponse.json(
        { error: "No valid fields provided to update.", code: "VALIDATION_ERROR" },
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

export async function DELETE(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;
  try {
    const { searchParams } = new URL(req.url);
    let doctorId = searchParams.get("doctorId")?.trim() || "";
    if (!doctorId) {
      const body = await req.json().catch(() => ({}));
      doctorId = typeof body?.doctorId === "string" ? body.doctorId.trim() : "";
    }
    if (!doctorId) {
      return NextResponse.json(
        { error: "doctorId is required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    await deleteDoctor(doctorId);
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not remove doctor",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
