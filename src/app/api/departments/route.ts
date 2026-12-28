import { NextResponse } from "next/server";
import { addDepartment } from "@/lib/db";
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
