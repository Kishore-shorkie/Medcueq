import { NextResponse } from "next/server";
import { addDepartment, deleteDepartment, QueueError } from "@/lib/db";
import { requireStaffRole } from "@/lib/requireAuth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;
  try {
    const body = await req.json();
    if (!body?.code || !body?.name) {
      return NextResponse.json(
        { error: "Department code and name are required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const id = await addDepartment({
      code: body.code,
      name: body.name,
      floor: body.floor,
      avgServiceMin: body.avgServiceMin,
      color: body.color,
      description: body.description,
    });
    return NextResponse.json(
      { id },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not add department",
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
    const departmentId = searchParams.get("departmentId")?.trim() || "";
    if (!departmentId) {
      return NextResponse.json(
        { error: "departmentId is required.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    await deleteDepartment(departmentId);
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof QueueError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not delete department",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
