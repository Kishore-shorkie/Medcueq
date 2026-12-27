import { NextResponse } from "next/server";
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
    const updated = setServerClinicStatus({
      isOpen: typeof body.isOpen === "boolean" ? body.isOpen : undefined,
      reason: typeof body.reason === "string" ? body.reason.trim() : undefined,
      message: typeof body.message === "string" ? body.message.trim() : undefined,
      reopenInfo:
        typeof body.reopenInfo === "string" ? body.reopenInfo.trim() : undefined,
    });
    return NextResponse.json(
      { status: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid clinic status payload" },
      { status: 400 }
    );
  }
}
