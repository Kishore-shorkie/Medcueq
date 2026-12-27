import { NextResponse } from "next/server";
import { emitQueueEvent } from "@/lib/events";
import { getServerClinicStatus, setServerClinicStatus } from "@/lib/clinicStatusServer";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { status: getServerClinicStatus() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    if (body === null || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid clinic status payload", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const updated = setServerClinicStatus({
      isOpen: typeof body.isOpen === "boolean" ? body.isOpen : undefined,
      reason:
        typeof body.reason === "string"
          ? body.reason.trim().slice(0, 120)
          : undefined,
      message:
        typeof body.message === "string"
          ? body.message.trim().slice(0, 400)
          : undefined,
      reopenInfo:
        typeof body.reopenInfo === "string"
          ? body.reopenInfo.trim().slice(0, 160)
          : undefined,
    });

    // Broadcast live to all open Patient & TV Display clients
    emitQueueEvent({ type: "queue_updated" });

    return NextResponse.json(
      { status: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid clinic status payload", code: "VALIDATION_ERROR" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
