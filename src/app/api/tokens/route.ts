import { NextResponse } from "next/server";
import { issueToken, QueueError } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { DEFAULT_CLINIC_SETTINGS } from "@/lib/clinicStatusServer";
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
    // Check PostgreSQL ClinicSettings so holiday lock survives restarts/multi-node
    let isClinicOpen = DEFAULT_CLINIC_SETTINGS.isOpen;
    let closedMessage = DEFAULT_CLINIC_SETTINGS.message;
    if (process.env.DATABASE_URL) {
      try {
        const settings = await prisma.clinicSettings.findUnique({
          where: { id: "default" },
        });
        if (settings) {
          isClinicOpen = settings.isOpen;
          closedMessage = settings.message || closedMessage;
        }
      } catch {
        // Leave clinic open default if settings table is unreachable
      }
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

    let resolvedName = typeof patientName === "string" ? patientName.trim() : "";
    let resolvedAge =
      patientAge !== undefined && patientAge !== null && patientAge !== ""
        ? Number(patientAge)
        : null;
    let resolvedGender =
      typeof patientGender === "string" ? patientGender.trim() : undefined;

    const cleanPhoneDigits =
      typeof patientPhone === "string" ? patientPhone.replace(/\D/g, "") : "";

    // Server-side authority: for existing patients, auto-resolve saved profile from OP# + Phone
    if (
      patientType === "existing" &&
      typeof opNumber === "string" &&
      opNumber.trim() &&
      cleanPhoneDigits.length >= 10 &&
      process.env.DATABASE_URL
    ) {
      const prior = await prisma.token.findFirst({
        where: {
          opNumber: { equals: opNumber.trim(), mode: "insensitive" },
          patientPhone: { contains: cleanPhoneDigits.slice(-10) },
        },
        select: { patientName: true, patientAge: true, patientGender: true },
        orderBy: { createdAt: "desc" },
      });
      if (prior) {
        resolvedName = resolvedName || prior.patientName;
        if (resolvedAge === null && prior.patientAge !== null) {
          resolvedAge = prior.patientAge;
        }
        if (!resolvedGender && prior.patientGender) {
          resolvedGender = prior.patientGender;
        }
      }
    }

    if (!departmentId || typeof departmentId !== "string") {
      return NextResponse.json(
        { error: "Please select a department.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (!resolvedName) {
      return NextResponse.json(
        { error: "Please enter the patient's name.", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (patientPhone && typeof patientPhone === "string") {
      if (cleanPhoneDigits.length > 0 && cleanPhoneDigits.length < 10) {
        return NextResponse.json(
          { error: "Please enter a valid 10-digit phone number.", code: "VALIDATION_ERROR" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
    }
    if (resolvedAge !== null) {
      if (!Number.isFinite(resolvedAge) || resolvedAge < 0 || resolvedAge > 120) {
        return NextResponse.json(
          { error: "Please enter a valid age between 0 and 120.", code: "VALIDATION_ERROR" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const safePriority: TokenPriority =
      priority === "emergency" || priority === "priority" ? priority : "normal";

    const idempotencyKey = req.headers.get("Idempotency-Key") || undefined;

    const token = await issueToken({
      departmentId,
      doctorId: doctorId || null,
      patientName: resolvedName,
      patientPhone,
      patientType: patientType === "existing" ? "existing" : "new",
      patientAge: resolvedAge,
      patientGender: resolvedGender,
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
