-- The entire learning record is server-only; active quiz answer keys are never
-- accessible through the browser-facing Supabase REST API.
create table if not exists public.student_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.student_state enable row level security;
revoke all on table public.student_state from anon, authenticated;
grant select, insert, update, delete on table public.student_state to service_role;
