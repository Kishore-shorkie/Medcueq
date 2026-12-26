import { NextResponse } from "next/server";
import { resetDemoData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await resetDemoData();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not reset demo data" },
      { status: 500 }
    );
  }
}
