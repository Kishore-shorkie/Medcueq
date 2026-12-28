import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/**
 * Privacy-safe existing patient lookup.
 * Requires BOTH OP number and registered phone (last 10 digits) to match
 * before returning the patient's saved name, age, and gender.
 */
export async function GET(req: Request) {
  const rl = checkRateLimit(req, "patient-lookup", 20, 60_000);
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
  const opNumber = (searchParams.get("opNumber") || "").trim();
  const phoneDigits = (searchParams.get("phone") || "").replace(/\D/g, "");

  if (!opNumber || phoneDigits.length < 10) {
    return NextResponse.json(
      { error: "OP number and valid 10-digit phone number are required.", code: "VALIDATION_ERROR" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const last10 = phoneDigits.slice(-10);

  const match = await prisma.token.findFirst({
    where: {
      opNumber: { equals: opNumber, mode: "insensitive" },
      patientPhone: { contains: last10 },
    },
    select: {
      patientName: true,
      patientAge: true,
      patientGender: true,
      opNumber: true,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!match) {
    return NextResponse.json(
      { found: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      found: true,
      patient: {
        name: match.patientName,
        age: match.patientAge,
        gender: match.patientGender,
        opNumber: match.opNumber,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
