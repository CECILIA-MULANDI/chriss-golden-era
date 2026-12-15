import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const REDIS_KEY = 'chriss:portrait';

function getUpstashConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  return url && token ? { url, token } : null;
}

async function upstashCommand(cfg, command) {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Upstash error (${res.status})`);
  return res.json();
}

export async function GET() {
  const upstash = getUpstashConfig();
  if (!upstash) {
    return NextResponse.json({ configured: false, src: null });
  }

  try {
    const data = await upstashCommand(upstash, ['GET', REDIS_KEY]);
    const src = typeof data?.result === 'string' && data.result.startsWith('data:image/') ? data.result : null;
    return NextResponse.json({ configured: true, src });
  } catch {
    return NextResponse.json({ configured: true, src: null }, { status: 502 });
  }
}

export async function POST(request) {
  const upstash = getUpstashConfig();
  if (!upstash) {
    return NextResponse.json({ configured: false }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const src = typeof body?.src === 'string' ? body.src : '';
  if (!src.startsWith('data:image/') || src.length > 900_000) {
    return NextResponse.json({ error: 'Invalid or oversized image.' }, { status: 400 });
  }

  try {
    await upstashCommand(upstash, ['SET', REDIS_KEY, src]);
    return NextResponse.json({ configured: true, ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not save portrait.' }, { status: 502 });
  }
}
