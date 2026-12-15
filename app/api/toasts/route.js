import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const REDIS_KEY = 'chriss:toasts';

function getUpstashConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  return url && token ? { url, token } : null;
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  return url && key ? { url, key } : null;
}

function supabaseHeaders(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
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
  if (!res.ok) {
    throw new Error(`Upstash error (${res.status})`);
  }
  return res.json();
}

export async function GET() {
  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      const data = await upstashCommand(upstash, ['GET', REDIS_KEY]);
      const count = Number(data?.result) || 0;
      return NextResponse.json({ configured: true, provider: 'upstash', count });
    } catch {
      return NextResponse.json({ configured: true, count: 0 }, { status: 502 });
    }
  }

  const supabase = getSupabaseConfig();
  if (supabase) {
    try {
      const res = await fetch(
        `${supabase.url}/rest/v1/celebration_counters?key=eq.toasts&select=count`,
        {
          headers: supabaseHeaders(supabase.key),
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        return NextResponse.json({ configured: true, count: 0 }, { status: 502 });
      }

      const rows = await res.json();
      const count = Array.isArray(rows) && rows[0] ? Number(rows[0].count) || 0 : 0;
      return NextResponse.json({ configured: true, provider: 'supabase', count });
    } catch {
      return NextResponse.json({ configured: true, count: 0 }, { status: 502 });
    }
  }

  return NextResponse.json({ configured: false, count: 0 });
}

export async function POST() {
  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      const data = await upstashCommand(upstash, ['INCR', REDIS_KEY]);
      const count = Number(data?.result) || 0;
      return NextResponse.json({ configured: true, provider: 'upstash', count });
    } catch {
      return NextResponse.json({ error: 'Unable to update toast count.' }, { status: 502 });
    }
  }

  const supabase = getSupabaseConfig();
  if (supabase) {
    try {
      const res = await fetch(`${supabase.url}/rest/v1/rpc/increment_toast_count`, {
        method: 'POST',
        headers: supabaseHeaders(supabase.key),
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const detail = await res.text();
        return NextResponse.json(
          { error: `Could not increment toast count (${res.status}): ${detail}` },
          { status: 502 }
        );
      }

      const count = Number(await res.json()) || 0;
      return NextResponse.json({ configured: true, provider: 'supabase', count });
    } catch {
      return NextResponse.json({ error: 'Unable to reach Supabase.' }, { status: 502 });
    }
  }

  return NextResponse.json({ configured: false }, { status: 503 });
}
