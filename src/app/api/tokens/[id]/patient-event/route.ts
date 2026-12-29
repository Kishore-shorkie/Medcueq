import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { emitQueueEvent } from "@/lib/events";
import { getInternetNow } from "@/lib/internetTime";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

type PatientEventAction = "step_out" | "return" | "near_cabin" | "cancel";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const rl = checkRateLimit(req, "patient-event", 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many updates. Please wait a moment.", code: "RATE_LIMITED" },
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
    const { id } = await context.params;
    const tokenNumber = decodeURIComponent(id).trim().toUpperCase();
    const body = await req.json().catch(() => ({}));
    const action = body.action as PatientEventAction;

    if (!["step_out", "return", "near_cabin", "cancel"].includes(action)) {
      return NextResponse.json(
        { error: "Unsupported action. Use step_out, return, near_cabin, or cancel." },
        { status: 400 }
      );
    }

    const token = await prisma.token.findFirst({
      where: { tokenNumber: { equals: tokenNumber, mode: "insensitive" } },
      orderBy: { createdAt: "desc" },
    });

    if (!token) {
      return NextResponse.json(
        { error: "Token not found." },
        { status: 404 }
      );
    }

    const now = await getInternetNow();
    if (action === "cancel") {
      const storedDigits = (token.patientPhone || "").replace(/\D/g, "");
      if (storedDigits.length >= 4) {
        const providedLast4 =
          typeof body.phoneLast4 === "string"
            ? body.phoneLast4.replace(/\D/g, "").slice(-4)
            : "";
        if (providedLast4.length !== 4 || !storedDigits.endsWith(providedLast4)) {
          return NextResponse.json(
            {
              error: "Please enter the last 4 digits of the registered phone number to cancel.",
              code: "FORBIDDEN",
            },
            { status: 403, headers: { "Cache-Control": "no-store" } }
          );
        }
      }
    }

    const updated =
      action === "cancel"
        ? await prisma.token.update({
            where: { id: token.id },
            data: {
              status: "skipped",
              completedAt: now,
              steppingOutUntil: null,
              note: token.note ? `${token.note} | Cancelled by patient` : "Cancelled by patient",
            },
          })
        : action === "step_out"
        ? await prisma.token.update({
            where: { id: token.id },
            data: { steppingOutUntil: new Date(now.getTime() + 5 * 60_000) },
          })
        : action === "return"
        ? await prisma.token.update({
            where: { id: token.id },
            data: { steppingOutUntil: null },
          })
        : await prisma.token.update({
            where: { id: token.id },
            data: { nearCabinAt: now, steppingOutUntil: null },
          });

    emitQueueEvent({
      type: "queue_updated",
      tokenNumber: updated.tokenNumber,
    });

    return NextResponse.json({
      ok: true,
      tokenNumber: updated.tokenNumber,
      steppingOutUntil: updated.steppingOutUntil,
      nearCabinAt: updated.nearCabinAt,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not record patient queue update.",
      },
      { status: 500 }
    );
  }
}
