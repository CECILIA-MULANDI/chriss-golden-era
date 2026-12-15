import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const REDIS_KEY = 'chriss:gallery';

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
    return NextResponse.json({ configured: false, photos: [] });
  }

  try {
    const data = await upstashCommand(upstash, ['LRANGE', REDIS_KEY, 0, 23]);
    const raw = Array.isArray(data?.result) ? data.result : [];
    const photos = raw
      .map((item) => {
        try {
          return typeof item === 'string' ? JSON.parse(item) : item;
        } catch {
          return null;
        }
      })
      .filter((p) => p && typeof p.src === 'string');
    return NextResponse.json({ configured: true, photos });
  } catch {
    return NextResponse.json({ configured: true, photos: [] }, { status: 502 });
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
  const title = String(body?.title || '').trim().slice(0, 60);
  if (!src.startsWith('data:image/') || src.length > 900_000) {
    return NextResponse.json({ error: 'Invalid or oversized image.' }, { status: 400 });
  }

  const photo = {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    src,
    title,
    caption: '',
  };

  try {
    await upstashCommand(upstash, ['LPUSH', REDIS_KEY, JSON.stringify(photo)]);
    await upstashCommand(upstash, ['LTRIM', REDIS_KEY, 0, 23]);
    return NextResponse.json({ configured: true, photo }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not save photo.' }, { status: 502 });
  }
}
