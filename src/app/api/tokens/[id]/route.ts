import { NextResponse } from "next/server";
import { getTokenByNumber, performTokenAction, type TokenAction } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS: TokenAction[] = [
  "call",
  "serve",
  "recall",
  "hold",
  "resume",
  "complete",
  "skip",
];

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = await getTokenByNumber(decodeURIComponent(id));
  if (!token) {
    return NextResponse.json({ error: "Token not found for today." }, { status: 404 });
  }
  return NextResponse.json({ token });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tokenId = Number(id);
    if (!Number.isFinite(tokenId)) {
      return NextResponse.json({ error: "Invalid token id" }, { status: 400 });
    }

    const body = await req.json();
    const action = body.action as TokenAction;
    if (!ALLOWED_ACTIONS.includes(action)) {
      return NextResponse.json({ error: "Unsupported token action" }, { status: 400 });
    }

    const token = await performTokenAction(tokenId, action, body.doctorId);
    return NextResponse.json({ token });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed" },
      { status: 400 }
    );
  }
}
