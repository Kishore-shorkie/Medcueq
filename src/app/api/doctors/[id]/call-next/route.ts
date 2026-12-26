import { NextResponse } from "next/server";
import { callNextToken } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const completeCurrent = body.completeCurrent !== false;
    const token = await callNextToken(id, completeCurrent);
    return NextResponse.json({ token });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not call next token" },
      { status: 400 }
    );
  }
}
