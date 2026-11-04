import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const functionUrl = process.env.NEON_FUNCTION_HELLO_BASE_URL;
  if (!functionUrl) {
    return NextResponse.json({ error: "Neon Function URL is not configured." }, { status: 503 });
  }

  try {
    const response = await fetch(functionUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    const body = await response.text();
    if (!response.ok || body.trim() !== "Hello from Neon Functions") {
      return NextResponse.json({ error: "Neon Function health check failed." }, { status: 502 });
    }
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Neon Function health check timed out or failed." }, { status: 502 });
  }
}
