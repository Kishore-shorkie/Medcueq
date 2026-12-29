import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { issueToken, QueueError } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { DEFAULT_CLINIC_SETTINGS } from "@/lib/clinicStatusServer";
import { checkRateLimit } from "@/lib/rateLimit";
import type { PriorityRequestStatus, TokenPriority } from "@/lib/types";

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
      requestedPriority,
      urgencyNote,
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

    let isStaffCaller = false;
    try {
      const session = await auth.api.getSession({ headers: req.headers });
      const role = (session?.user as { role?: string } | undefined)?.role;
      isStaffCaller = Boolean(
        session?.user && (role === "admin" || role === "receptionist" || role === "doctor")
      );
    } catch {
      isStaffCaller = false;
    }

    const parsedPriority: TokenPriority =
      priority === "emergency" || priority === "priority" ? priority : "normal";
    const parsedRequestedPriority: TokenPriority | null =
      requestedPriority === "emergency" || requestedPriority === "priority"
        ? requestedPriority
        : parsedPriority !== "normal"
          ? parsedPriority
          : null;
    const cleanUrgencyNote =
      typeof urgencyNote === "string" ? urgencyNote.trim().slice(0, 160) : "";

    // Public patients cannot self-promote priority directly; Receptionist must verify & approve first.
    const safePriority: TokenPriority = isStaffCaller ? parsedPriority : "normal";
    const safeRequestedPriority: TokenPriority | null = isStaffCaller
      ? parsedPriority !== "normal"
        ? parsedPriority
        : parsedRequestedPriority
      : parsedRequestedPriority || (cleanUrgencyNote ? "priority" : null);
    const priorityStatus: PriorityRequestStatus =
      isStaffCaller && safePriority !== "normal"
        ? "approved"
        : safeRequestedPriority
          ? "pending"
          : "none";

    const idempotencyKey = req.headers.get("Idempotency-Key") || undefined;

    const resolvedUrgencyNote =
      cleanUrgencyNote ||
      (safeRequestedPriority === "emergency"
        ? "Accident / Emergency"
        : safeRequestedPriority === "priority"
          ? "Aged / Priority Case"
          : "");

    const issuePayload = {
      departmentId,
      doctorId: doctorId || null,
      patientName: resolvedName,
      patientPhone,
      patientType: (patientType === "existing" ? "existing" : "new") as "new" | "existing",
      patientAge: resolvedAge,
      patientGender: resolvedGender,
      opNumber,
      reason,
      priority: safePriority,
      requestedPriority: safeRequestedPriority,
      urgencyNote: resolvedUrgencyNote || undefined,
      priorityStatus,
      idempotencyKey,
    };

    const isTransientDbErr = (err: unknown) => {
      const msg = err instanceof Error ? err.message : "";
      const code = (err as { code?: string })?.code;
      return (
        code === "P1001" ||
        code === "P1017" ||
        /can't reach database server|connection|econnreset|etimedout/i.test(msg)
      );
    };

    let token;
    try {
      token = await issueToken(issuePayload);
    } catch (firstErr) {
      if (!isTransientDbErr(firstErr)) throw firstErr;
      await new Promise((r) => setTimeout(r, 650));
      token = await issueToken(issuePayload);
    }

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
    const msg = err instanceof Error ? err.message : "";
    const code = (err as { code?: string })?.code;
    if (
      code === "P1001" ||
      code === "P1017" ||
      /prisma\.|can't reach database server|neon\.tech/i.test(msg)
    ) {
      return NextResponse.json(
        {
          error:
            "Unable to reach the clinic queue database right now. Please tap Continue again in a moment.",
          code: "DB_UNAVAILABLE",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        error: msg || "Could not issue token",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }
}
