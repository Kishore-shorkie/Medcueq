import { NextResponse } from "next/server";
import {
  getTokenByNumber,
  performTokenAction,
  QueueError,
  updateTokenPriority,
  type TokenAction,
} from "@/lib/db";
import { requireStaffRole } from "@/lib/requireAuth";
import type { PriorityRequestStatus, TokenPriority } from "@/lib/types";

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

    if (body.action === "set_priority") {
      const callerRole = authResult.staff.role;
      if (callerRole !== "receptionist" && callerRole !== "admin") {
        return NextResponse.json(
          { error: "Only Receptionist or Admin can update patient priority.", code: "FORBIDDEN" },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }
      const priority = body.priority as TokenPriority;
      if (priority !== "normal" && priority !== "priority" && priority !== "emergency") {
        return NextResponse.json(
          { error: "Invalid priority value.", code: "VALIDATION_ERROR" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      const priorityStatus =
        body.priorityStatus === "approved" ||
        body.priorityStatus === "declined" ||
        body.priorityStatus === "none"
          ? (body.priorityStatus as PriorityRequestStatus)
          : undefined;
      const token = await updateTokenPriority(tokenId, priority, priorityStatus);
      return NextResponse.json(
        { token },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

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
