import { NextResponse } from "next/server";
import { emitQueueEvent } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { requireStaffRole } from "@/lib/requireAuth";
import {
  DEFAULT_CLINIC_SETTINGS,
  type ServerClinicStatus,
} from "@/lib/clinicStatusServer";

export const dynamic = "force-dynamic";

const CLINIC_STATUS_CACHE_TTL_MS = 30_000;
let cachedClinicStatus: { value: ServerClinicStatus; expiresAt: number } | null = null;

async function readClinicStatus(): Promise<ServerClinicStatus> {
  const now = Date.now();
  if (cachedClinicStatus && now < cachedClinicStatus.expiresAt) {
    return cachedClinicStatus.value;
  }

  if (process.env.DATABASE_URL) {
    const row = await prisma.clinicSettings.findUnique({
      where: { id: "default" },
    });
    if (row) {
      const value: ServerClinicStatus = {
        clinicName: row.clinicName,
        clinicLocation: row.clinicLocation,
        clinicTagline: row.clinicTagline,
        supportPhone: row.supportPhone,
        isOpen: row.isOpen,
        reason: row.reason,
        message: row.message,
        reopenInfo: row.reopenInfo,
        updatedAt: row.updatedAt.toISOString(),
      };
      cachedClinicStatus = { value, expiresAt: now + CLINIC_STATUS_CACHE_TTL_MS };
      return value;
    }
  }
  return { ...DEFAULT_CLINIC_SETTINGS };
}

export async function GET() {
  const status = await readClinicStatus();
  return NextResponse.json(
    { status },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(req: Request) {
  const authResult = await requireStaffRole(req, ["admin"]);
  if (authResult.response) return authResult.response;

  const rl = checkRateLimit(req, "clinic-status", 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many status updates. Please wait a moment.", code: "RATE_LIMITED" },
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
    const body = await req.json();
    if (body === null || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid clinic status payload", code: "VALIDATION_ERROR" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const patch = {
      clinicName:
        typeof body.clinicName === "string"
          ? body.clinicName.trim().slice(0, 120)
          : undefined,
      clinicLocation:
        typeof body.clinicLocation === "string"
          ? body.clinicLocation.trim().slice(0, 120)
          : undefined,
      clinicTagline:
        typeof body.clinicTagline === "string"
          ? body.clinicTagline.trim().slice(0, 160)
          : undefined,
      supportPhone:
        typeof body.supportPhone === "string"
          ? body.supportPhone.trim().slice(0, 60)
          : undefined,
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
    };

    const saved = await prisma.clinicSettings.upsert({
      where: { id: "default" },
      update: {
        ...(patch.clinicName ? { clinicName: patch.clinicName } : {}),
        ...(patch.clinicLocation !== undefined ? { clinicLocation: patch.clinicLocation } : {}),
        ...(patch.clinicTagline !== undefined ? { clinicTagline: patch.clinicTagline } : {}),
        ...(patch.supportPhone !== undefined ? { supportPhone: patch.supportPhone } : {}),
        ...(patch.isOpen !== undefined ? { isOpen: patch.isOpen } : {}),
        ...(patch.reason !== undefined ? { reason: patch.reason } : {}),
        ...(patch.message !== undefined ? { message: patch.message } : {}),
        ...(patch.reopenInfo !== undefined ? { reopenInfo: patch.reopenInfo } : {}),
      },
      create: {
        id: "default",
        clinicName: patch.clinicName || DEFAULT_CLINIC_SETTINGS.clinicName,
        clinicLocation: patch.clinicLocation || DEFAULT_CLINIC_SETTINGS.clinicLocation,
        clinicTagline: patch.clinicTagline || DEFAULT_CLINIC_SETTINGS.clinicTagline,
        supportPhone: patch.supportPhone || DEFAULT_CLINIC_SETTINGS.supportPhone,
        isOpen: patch.isOpen ?? true,
        reason: patch.reason ?? DEFAULT_CLINIC_SETTINGS.reason,
        message: patch.message ?? DEFAULT_CLINIC_SETTINGS.message,
        reopenInfo: patch.reopenInfo ?? DEFAULT_CLINIC_SETTINGS.reopenInfo,
      },
    });

    const updated: ServerClinicStatus = {
      clinicName: saved.clinicName,
      clinicLocation: saved.clinicLocation,
      clinicTagline: saved.clinicTagline,
      supportPhone: saved.supportPhone,
      isOpen: saved.isOpen,
      reason: saved.reason,
      message: saved.message,
      reopenInfo: saved.reopenInfo,
      updatedAt: saved.updatedAt.toISOString(),
    };

    // Update cache immediately so GET reflects changes with zero stale reads
    cachedClinicStatus = {
      value: updated,
      expiresAt: Date.now() + CLINIC_STATUS_CACHE_TTL_MS,
    };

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
