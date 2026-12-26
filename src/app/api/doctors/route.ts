import { NextResponse } from "next/server";
import { addDoctor, updateDoctorStatus } from "@/lib/db";
import type { DoctorStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const id = await addDoctor({
      name: body.name,
      specialty: body.specialty,
      departmentId: body.departmentId,
      cabin: body.cabin,
      avgConsultMin: body.avgConsultMin,
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not add doctor" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const status = body.status as DoctorStatus;
    if (!["active", "break", "offline"].includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    await updateDoctorStatus(body.doctorId, status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not update doctor" },
      { status: 400 }
    );
  }
}
