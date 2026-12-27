import { NextResponse } from "next/server";
import { addDoctor, updateDoctorStatus } from "@/lib/db";
import type { DoctorStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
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
  try {
    const body = await req.json();
    const status = body.status as DoctorStatus;
    if (!body?.doctorId || !["active", "break", "offline"].includes(status)) {
      return NextResponse.json(
        { error: "Valid doctorId and status are required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    await updateDoctorStatus(body.doctorId, status);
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
