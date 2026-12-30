import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const GEMINI_TTS_MODEL =
  process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE || "Sulafat";

const ttsMemoryCache = new Map<string, { bytes: Uint8Array; mime: string }>();
const MAX_CACHE_ENTRIES = 64;

function formatTokenForSpeech(tokenNumber: string): string {
  const clean = tokenNumber.trim().toUpperCase();
  const [prefix, rest] = clean.split("-");
  if (!rest) return clean;
  const spokenPrefix = prefix.length === 1 ? prefix : prefix.split("").join(" ");
  const digits = rest.replace(/^0+(?=\d)/, (zeros) => "oh ".repeat(zeros.length));
  return `${spokenPrefix} ${digits.trim()}`;
}

function wrapPcmAsWav(pcmBytes: Uint8Array, sampleRate = 24000): Uint8Array {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBytes.byteLength;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);
  new Uint8Array(buffer, 44).set(pcmBytes);

  return new Uint8Array(buffer);
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "tts", 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limited", fallback: true },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { fallback: true, configured: false, reason: "GEMINI_API_KEY not configured" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = await req.json();
    const tokenNumber =
      typeof body?.tokenNumber === "string"
        ? body.tokenNumber.trim().slice(0, 20)
        : "";
    const cabin =
      typeof body?.cabin === "string" ? body.cabin.trim().slice(0, 40) : "";
    const urgent = Boolean(body?.urgent);
    const mode: "tv" | "mobile" = body?.mode === "mobile" ? "mobile" : "tv";

    if (!tokenNumber) {
      return NextResponse.json(
        { error: "tokenNumber is required", fallback: true },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const spokenToken = formatTokenForSpeech(tokenNumber);
    const spokenCabin = cabin || "the consultation cabin";
    const announcement =
      mode === "mobile"
        ? urgent
          ? `Urgent call. Your turn now. Token number ${spokenToken}, please proceed to ${spokenCabin}.`
          : `Your turn now. Token number ${spokenToken}, please proceed to ${spokenCabin}.`
        : urgent
          ? `Urgent call. Token number ${spokenToken}, please proceed to ${spokenCabin}.`
          : `Token number ${spokenToken}, please proceed to ${spokenCabin}.`;

    const cacheKey = `${GEMINI_TTS_VOICE}|${announcement}`;
    const cached = ttsMemoryCache.get(cacheKey);
    if (cached) {
      return new NextResponse(Buffer.from(cached.bytes), {
        status: 200,
        headers: {
          "Content-Type": cached.mime,
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const promptText = `Speak calmly in a gentle, warm, soft female hospital receptionist voice at a clear steady pace: "${announcement}"`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      GEMINI_TTS_MODEL
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(4500),
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: GEMINI_TTS_VOICE,
              },
            },
          },
        },
      }),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { fallback: true, reason: `Gemini TTS HTTP ${upstream.status}` },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const json = await upstream.json();
    const parts = json?.candidates?.[0]?.content?.parts as
      | Array<{ inlineData?: { data?: string; mimeType?: string } }>
      | undefined;
    const inline = parts?.find((p) => p?.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      return NextResponse.json(
        { fallback: true, reason: "No audio returned from Gemini" },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rawBytes: Uint8Array = Uint8Array.from(Buffer.from(inline.data, "base64"));
    const mimeRaw = inline.mimeType || "audio/L16;codec=pcm;rate=24000";
    let outBytes: Uint8Array = rawBytes;
    let outMime = mimeRaw;

    if (/audio\/l16|pcm/i.test(mimeRaw)) {
      const rateMatch = mimeRaw.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
      outBytes = wrapPcmAsWav(rawBytes, sampleRate);
      outMime = "audio/wav";
    }

    if (ttsMemoryCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = ttsMemoryCache.keys().next().value;
      if (oldestKey) ttsMemoryCache.delete(oldestKey);
    }
    ttsMemoryCache.set(cacheKey, { bytes: outBytes, mime: outMime });

    return new NextResponse(Buffer.from(outBytes), {
      status: 200,
      headers: {
        "Content-Type": outMime,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { fallback: true, reason: "Gemini TTS request failed" },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
