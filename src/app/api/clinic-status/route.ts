import { NextResponse } from "next/server";
import { emitQueueEvent } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getServerClinicStatus,
  setServerClinicStatus,
  type ServerClinicStatus,
} from "@/lib/clinicStatusServer";

export const dynamic = "force-dynamic";

async function readClinicStatus(): Promise<ServerClinicStatus> {
  if (process.env.DATABASE_URL) {
    try {
      const row = await prisma.clinicSettings.findUnique({
        where: { id: "default" },
      });
      if (row) {
        return {
          isOpen: row.isOpen,
          reason: row.reason,
          message: row.message,
          reopenInfo: row.reopenInfo,
          updatedAt: row.updatedAt.toISOString(),
        };
      }
    } catch {
      // Fallback to local temp store until migrations are pushed
    }
  }
  return getServerClinicStatus();
}

export async function GET() {
  const status = await readClinicStatus();
  return NextResponse.json(
    { status },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(req: Request) {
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

    // Keep local demo fallback in sync
    let updated = setServerClinicStatus(patch);

    // Persist to PostgreSQL when DATABASE_URL is configured
    if (process.env.DATABASE_URL) {
      try {
        const saved = await prisma.clinicSettings.upsert({
          where: { id: "default" },
          update: {
            ...(patch.isOpen !== undefined ? { isOpen: patch.isOpen } : {}),
            ...(patch.reason !== undefined ? { reason: patch.reason } : {}),
            ...(patch.message !== undefined ? { message: patch.message } : {}),
            ...(patch.reopenInfo !== undefined
              ? { reopenInfo: patch.reopenInfo }
              : {}),
          },
          create: {
            id: "default",
            isOpen: updated.isOpen,
            reason: updated.reason,
            message: updated.message,
            reopenInfo: updated.reopenInfo,
          },
        });
        updated = {
          isOpen: saved.isOpen,
          reason: saved.reason,
          message: saved.message,
          reopenInfo: saved.reopenInfo,
          updatedAt: saved.updatedAt.toISOString(),
        };
      } catch {
        // Fallback already updated above
      }
    }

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
