-- Run this once in your Supabase project:
-- Dashboard -> SQL Editor -> New query -> Paste & Run

create table if not exists public.guestbook_notes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 50),
  tag text not null default 'Celebration Guest' check (char_length(tag) <= 60),
  message text not null check (char_length(trim(message)) between 1 and 320),
  created_at timestamptz not null default now()
);

create index if not exists guestbook_notes_created_at_idx
  on public.guestbook_notes (created_at desc);

create table if not exists public.celebration_counters (
  key text primary key,
  count bigint not null default 0
);

insert into public.celebration_counters (key, count)
values ('toasts', 0)
on conflict (key) do nothing;

-- Atomic increment so simultaneous toasts are never lost
create or replace function public.increment_toast_count()
returns bigint
language plpgsql
security definer
as $$
declare
  new_count bigint;
begin
  insert into public.celebration_counters (key, count)
  values ('toasts', 1)
  on conflict (key)
  do update set count = public.celebration_counters.count + 1
  returning count into new_count;

  return new_count;
end;
$$;

-- Enable Row Level Security (server API route uses service_role key;
-- public read/insert policies also allow anon key if preferred)
alter table public.guestbook_notes enable row level security;
alter table public.celebration_counters enable row level security;

drop policy if exists "Public can read guestbook notes" on public.guestbook_notes;
create policy "Public can read guestbook notes"
  on public.guestbook_notes for select
  using (true);

drop policy if exists "Public can post guestbook notes" on public.guestbook_notes;
create policy "Public can post guestbook notes"
  on public.guestbook_notes for insert
  with check (true);

drop policy if exists "Public can read counters" on public.celebration_counters;
create policy "Public can read counters"
  on public.celebration_counters for select
  using (true);

grant execute on function public.increment_toast_count() to anon, authenticated, service_role;
