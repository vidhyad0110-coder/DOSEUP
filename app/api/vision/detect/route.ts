import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const PILL_SERVER = process.env.PILL_SERVER_URL ?? 'http://127.0.0.1:8765';

export async function GET() {
  // Health-check: ping the Python server
  try {
    const r = await fetch(`${PILL_SERVER}/health`, { signal: AbortSignal.timeout(3000) });
    const body = await r.json();
    return NextResponse.json({ ok: true, ...body });
  } catch {
    return NextResponse.json({ ok: false, error: 'pill-server not reachable' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { image?: string };
    const { image } = body;

    if (!image || image.length < 100) {
      return NextResponse.json({ detected: false, confidence: 0, label: '', error: 'Missing image' }, { status: 400 });
    }

    // Forward to Python inference-sdk server
    const res = await fetch(`${PILL_SERVER}/detect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ detected: false, confidence: 0, label: '', error: `pill-server: ${err.slice(0, 200)}` });
    }

    const data = await res.json();
    return NextResponse.json(data);

  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[vision/detect] error:', msg);
    return NextResponse.json(
      { detected: false, confidence: 0, label: '', error: msg },
      { status: 200 },
    );
  }
}


