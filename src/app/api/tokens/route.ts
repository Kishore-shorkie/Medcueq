import { NextResponse } from "next/server";
import { issueToken } from "@/lib/db";
import type { TokenPriority } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      departmentId,
      doctorId,
      patientName,
      patientPhone,
      patientType,
      patientAge,
      patientGender,
      opNumber,
      reason,
      priority,
    } = body;

    if (!departmentId || typeof departmentId !== "string") {
      return NextResponse.json({ error: "Please select a department." }, { status: 400 });
    }
    if (!patientName || typeof patientName !== "string" || !patientName.trim()) {
      return NextResponse.json({ error: "Please enter the patient's name." }, { status: 400 });
    }

    const safePriority: TokenPriority =
      priority === "emergency" || priority === "priority" ? priority : "normal";

    const token = await issueToken({
      departmentId,
      doctorId: doctorId || null,
      patientName,
      patientPhone,
      patientType: patientType === "existing" ? "existing" : "new",
      patientAge: patientAge ? Number(patientAge) : null,
      patientGender,
      opNumber,
      reason,
      priority: safePriority,
    });

    return NextResponse.json({ token }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not issue token" },
      { status: 400 }
    );
  }
}
