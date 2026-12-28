import { NextResponse } from "next/server";
import { callNextToken } from "@/lib/db";
import { requireStaffRole } from "@/lib/requireAuth";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireStaffRole(req, ["admin", "doctor", "receptionist"]);
  if (authResult.response) return authResult.response;
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const completeCurrent = body.completeCurrent !== false;
    const note = typeof body.note === "string" ? body.note : undefined;
    const token = await callNextToken(id, completeCurrent, note);
    return NextResponse.json(
      { token },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not call next token",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
