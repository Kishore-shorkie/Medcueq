import { NextResponse } from "next/server";
import { getTokenByNumber, performTokenAction, QueueError, type TokenAction } from "@/lib/db";
import { requireStaffRole } from "@/lib/requireAuth";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS: TokenAction[] = [
  "call",
  "serve",
  "recall",
  "hold",
  "resume",
  "complete",
  "skip",
];

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = await getTokenByNumber(decodeURIComponent(id));
  if (!token) {
    return NextResponse.json(
      { error: "Token not found for today.", code: "NOT_FOUND" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    { token },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireStaffRole(req, ["admin", "doctor", "receptionist"]);
  if (authResult.response) return authResult.response;
  try {
    const { id } = await context.params;
    const tokenId = Number(id);
    if (!Number.isFinite(tokenId)) {
      return NextResponse.json({ error: "Invalid token id" }, { status: 400 });
    }

    const body = await req.json();
    const action = body.action as TokenAction;
    if (!ALLOWED_ACTIONS.includes(action)) {
      return NextResponse.json({ error: "Unsupported token action" }, { status: 400 });
    }

    const note = typeof body.note === "string" ? body.note : undefined;
    const token = await performTokenAction(tokenId, action, body.doctorId, note);
    return NextResponse.json(
      { token },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof QueueError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed", code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }
}
