import { NextResponse } from "next/server";
import { resetDemoData } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";
import { requireStaffRole } from "@/lib/requireAuth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;

  // Never allow accidental demo-data wipes in production unless explicitly enabled
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEMO_RESET !== "true"
  ) {
    return NextResponse.json(
      {
        error: "Demo reset is disabled in production.",
        code: "FORBIDDEN",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rl = checkRateLimit(req, "admin-reset", 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait before retrying.", code: "RATE_LIMITED" },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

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
