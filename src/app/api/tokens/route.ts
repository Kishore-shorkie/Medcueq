import { NextResponse } from "next/server";
import { issueToken, QueueError } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { getServerClinicStatus } from "@/lib/clinicStatusServer";
import { checkRateLimit } from "@/lib/rateLimit";
import type { TokenPriority } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "tokens-create", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many booking requests. Please wait a moment.", code: "RATE_LIMITED" },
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
    // Check PostgreSQL ClinicSettings first so holiday lock survives restarts/multi-node
    let isClinicOpen = true;
    let closedMessage = "Online token booking is currently closed for a holiday.";
    if (process.env.DATABASE_URL) {
      try {
        const settings = await prisma.clinicSettings.findUnique({
          where: { id: "default" },
        });
        if (settings) {
          isClinicOpen = settings.isOpen;
          closedMessage = settings.message || closedMessage;
        } else {
          const fallback = getServerClinicStatus();
          isClinicOpen = fallback.isOpen;
          closedMessage = fallback.message || closedMessage;
        }
      } catch {
        const fallback = getServerClinicStatus();
        isClinicOpen = fallback.isOpen;
        closedMessage = fallback.message || closedMessage;
      }
    } else {
      const clinicStatus = getServerClinicStatus();
      isClinicOpen = clinicStatus.isOpen;
      closedMessage = clinicStatus.message || closedMessage;
    }

    if (!isClinicOpen) {
      return NextResponse.json(
        { error: closedMessage, code: "BOOKING_CLOSED" },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = await req.json();
    const {
      departmentId,
      doctorId,
      patientName,
      patientPhone,
      patientType,
      patientAge,
      patientGender,
      opNumber,
      reason,
      priority,
    } = body;

    if (!departmentId || typeof departmentId !== "string") {
      return NextResponse.json({ error: "Please select a department." }, { status: 400 });
    }
    if (!patientName || typeof patientName !== "string" || !patientName.trim()) {
      return NextResponse.json({ error: "Please enter the patient's name." }, { status: 400 });
    }
    if (patientPhone && typeof patientPhone === "string") {
      const digits = patientPhone.replace(/\D/g, "");
      if (digits.length > 0 && digits.length < 10) {
        return NextResponse.json(
          { error: "Please enter a valid 10-digit phone number." },
          { status: 400 }
        );
      }
    }
    if (patientAge !== undefined && patientAge !== null && patientAge !== "") {
      const ageNum = Number(patientAge);
      if (!Number.isFinite(ageNum) || ageNum < 0 || ageNum > 120) {
        return NextResponse.json(
          { error: "Please enter a valid age between 0 and 120." },
          { status: 400 }
        );
      }
    }

    const safePriority: TokenPriority =
      priority === "emergency" || priority === "priority" ? priority : "normal";

    const idempotencyKey = req.headers.get("Idempotency-Key") || undefined;

    const token = await issueToken({
      departmentId,
      doctorId: doctorId || null,
      patientName,
      patientPhone,
      patientType: patientType === "existing" ? "existing" : "new",
      patientAge: patientAge ? Number(patientAge) : null,
      patientGender,
      opNumber,
      reason,
      priority: safePriority,
      idempotencyKey,
    });

    return NextResponse.json(
      { token },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof QueueError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not issue token",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }
}
