import { NextResponse } from "next/server";
import { resetDemoData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await resetDemoData();
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not reset demo data",
        code: "INTERNAL_ERROR",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
