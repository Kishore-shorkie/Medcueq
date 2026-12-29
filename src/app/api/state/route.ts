import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSnapshot } from "@/lib/db";
import type { Token } from "@/lib/types";

export const dynamic = "force-dynamic";

function maskName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Patient";
  if (parts.length === 1) return `${parts[0][0].toUpperCase()}.`;
  return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1][0].toUpperCase()}.`;
}

function redactTokenForPublic(t: Token): Token {
  return {
    ...t,
    patientName: maskName(t.patientName),
    patientPhone: null,
    opNumber: null,
    reason: null,
    note: null,
    urgencyNote: null,
    requestedPriority: null,
  };
}

export async function GET(req: Request) {
  try {
    const snapshot = await getSnapshot();

    // Check if caller has an authenticated staff session
    let isStaff = false;
    try {
      const session = await auth.api.getSession({ headers: req.headers });
      const role = (session?.user as { role?: string } | undefined)?.role;
      isStaff = Boolean(
        session?.user && (role === "admin" || role === "doctor" || role === "receptionist")
      );
    } catch {
      isStaff = false;
    }

    if (isStaff) {
      return NextResponse.json(snapshot, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    // Public callers (/, /track, /display) never receive phone numbers, OP#, reasons, or doctor notes
    const publicSnapshot = {
      ...snapshot,
      doctors: snapshot.doctors.map((d) => ({
        ...d,
        currentToken: d.currentToken ? redactTokenForPublic(d.currentToken) : null,
      })),
      activeCalls: snapshot.activeCalls.map(redactTokenForPublic),
      waitingTokens: snapshot.waitingTokens.map(redactTokenForPublic),
      heldTokens: snapshot.heldTokens.map(redactTokenForPublic),
      recentCompleted: snapshot.recentCompleted.map(redactTokenForPublic),
      tokens: snapshot.tokens.map(redactTokenForPublic),
    };

    return NextResponse.json(publicSnapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load queue state" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
