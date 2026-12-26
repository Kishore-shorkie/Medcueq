import { NextResponse } from "next/server";
import { addDepartment } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const id = await addDepartment({
      code: body.code,
      name: body.name,
      floor: body.floor,
      avgServiceMin: body.avgServiceMin,
      color: body.color,
      description: body.description,
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not add department" },
      { status: 400 }
    );
  }
}
