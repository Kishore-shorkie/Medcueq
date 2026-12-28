import { NextResponse } from "next/server";
import { emitQueueEvent } from "@/lib/events";
import { getDemoLiveQueue, setDemoLiveQueue } from "@/lib/liveQueueServer";
import { requireStaffRole } from "@/lib/requireAuth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { queue: getDemoLiveQueue() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const authResult = await requireStaffRole(req, ["admin", "doctor", "receptionist"]);
  if (authResult.response) return authResult.response;
  try {
    const body = await req.json();
    if (
      !body?.nowServing ||
      typeof body.nowServing.tokenNumber !== "string" ||
      !body.nowServing.tokenNumber.trim() ||
      !Array.isArray(body?.upNext)
    ) {
      return NextResponse.json(
        { error: "Invalid queue payload", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const updated = setDemoLiveQueue({
      nowServing: body.nowServing,
      upNext: body.upNext,
    });

    // Push live call event over SSE so TV Display updates & chimes immediately
    emitQueueEvent({
      type: "token_called",
      tokenNumber: updated.nowServing.tokenNumber,
      cabin: updated.nowServing.cabin || null,
      doctorName: updated.nowServing.doctorName || null,
    });

    return NextResponse.json(
      { queue: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to update live queue", code: "VALIDATION_ERROR" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
