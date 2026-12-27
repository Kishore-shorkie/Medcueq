import { NextResponse } from "next/server";
import { getDemoLiveQueue, setDemoLiveQueue } from "@/lib/liveQueueServer";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { queue: getDemoLiveQueue() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body?.nowServing || !Array.isArray(body?.upNext)) {
      return NextResponse.json({ error: "Invalid queue payload" }, { status: 400 });
    }
    const updated = setDemoLiveQueue({
      nowServing: body.nowServing,
      upNext: body.upNext,
    });
    return NextResponse.json(
      { queue: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Failed to update live queue" }, { status: 400 });
  }
}
