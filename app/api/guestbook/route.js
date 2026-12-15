import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const REDIS_KEY = 'chriss:guestbook';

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
      const data = await upstashCommand(upstash, ['LRANGE', REDIS_KEY, 0, 99]);
      const rawList = Array.isArray(data?.result) ? data.result : [];
      const notes = rawList
        .map((item) => {
          try {
            return typeof item === 'string' ? JSON.parse(item) : item;
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      return NextResponse.json({ configured: true, provider: 'upstash', notes });
    } catch {
      return NextResponse.json(
        { configured: true, notes: [], error: 'Unable to reach Upstash Redis.' },
        { status: 502 }
      );
    }
  }

  const supabase = getSupabaseConfig();
  if (supabase) {
    try {
      const res = await fetch(
        `${supabase.url}/rest/v1/guestbook_notes?select=id,name,tag,message,created_at&order=created_at.desc&limit=100`,
        {
          headers: supabaseHeaders(supabase.key),
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        const detail = await res.text();
        return NextResponse.json(
          { configured: true, notes: [], error: `Supabase read failed (${res.status}): ${detail}` },
          { status: 502 }
        );
      }

      const notes = await res.json();
      return NextResponse.json({
        configured: true,
        provider: 'supabase',
        notes: Array.isArray(notes) ? notes : [],
      });
    } catch {
      return NextResponse.json(
        { configured: true, notes: [], error: 'Unable to reach Supabase.' },
        { status: 502 }
      );
    }
  }

  return NextResponse.json({ configured: false, notes: [] });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const name = String(body?.name || '').trim().slice(0, 50);
  const tag = String(body?.tag || 'Celebration Guest').trim().slice(0, 60) || 'Celebration Guest';
  const message = String(body?.message || '').trim().slice(0, 320);

  if (!name || !message) {
    return NextResponse.json({ error: 'Name and birthday wish are required.' }, { status: 400 });
  }

  const upstash = getUpstashConfig();
  if (upstash) {
    const note = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      tag,
      message,
      created_at: new Date().toISOString(),
    };
    try {
      await upstashCommand(upstash, ['LPUSH', REDIS_KEY, JSON.stringify(note)]);
      return NextResponse.json({ configured: true, provider: 'upstash', note }, { status: 201 });
    } catch {
      return NextResponse.json({ error: 'Unable to save note to Upstash Redis.' }, { status: 502 });
    }
  }

  const supabase = getSupabaseConfig();
  if (supabase) {
    try {
      const res = await fetch(`${supabase.url}/rest/v1/guestbook_notes`, {
        method: 'POST',
        headers: supabaseHeaders(supabase.key, { Prefer: 'return=representation' }),
        body: JSON.stringify({ name, tag, message }),
      });

      if (!res.ok) {
        const detail = await res.text();
        return NextResponse.json(
          { error: `Could not save note (${res.status}): ${detail}` },
          { status: 502 }
        );
      }

      const rows = await res.json();
      const note = Array.isArray(rows) ? rows[0] : rows;
      return NextResponse.json({ configured: true, provider: 'supabase', note }, { status: 201 });
    } catch {
      return NextResponse.json({ error: 'Unable to reach Supabase.' }, { status: 502 });
    }
  }

  return NextResponse.json(
    { configured: false, error: 'Database is not configured yet.' },
    { status: 503 }
  );
}
