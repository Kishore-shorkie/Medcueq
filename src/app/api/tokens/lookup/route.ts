import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDayKey } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/**
 * Privacy-safe token lookup by phone number (returns today's token number,
 * doctor name, cabin, and status without leaking full patient names/PII).
 * Strips spaces, dashes, and country codes before comparing so any format matches.
 */
export async function GET(req: Request) {
  const rl = checkRateLimit(req, "token-phone-lookup", 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many lookups. Please wait a moment.", code: "RATE_LIMITED" },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawPhone = (searchParams.get("phone") || "").replace(/\D/g, "");
  if (rawPhone.length < 10) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit phone number.", code: "VALIDATION_ERROR" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const last10 = rawPhone.slice(-10);
  const dayKey = getDayKey();

  const todaysTokens = await prisma.token.findMany({
    where: {
      dayKey,
      patientPhone: { not: null },
    },
    select: {
      tokenNumber: true,
      status: true,
      patientPhone: true,
      doctor: { select: { name: true, cabin: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const matches = todaysTokens
    .filter((t) => {
      const storedDigits = (t.patientPhone || "").replace(/\D/g, "");
      return storedDigits.length >= 10 && storedDigits.slice(-10) === last10;
    })
    .slice(0, 5);

  const results = matches.map((t) => ({
    tokenNumber: t.tokenNumber,
    status: t.status,
    doctorName: t.doctor?.name ?? "Assigned Doctor",
    cabin: t.doctor?.cabin ?? "",
  }));

  return NextResponse.json(
    { tokens: results },
    { headers: { "Cache-Control": "no-store" } }
  );
}
