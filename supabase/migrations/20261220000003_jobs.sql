-- Background job queue processed in small batches by the worker route.

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'running', 'done', 'failed', 'cancelled')),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  -- prevents the same work from being queued twice (e.g. one collection per channel)
  dedupe_key text,
  brand_id uuid references public.brands (id) on delete cascade,
  result jsonb,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger jobs_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

create unique index jobs_dedupe_active_idx on public.jobs (dedupe_key)
  where dedupe_key is not null and status in ('pending', 'running');
create index jobs_ready_idx on public.jobs (run_after) where status = 'pending';
create index jobs_running_idx on public.jobs (locked_at) where status = 'running';
create index jobs_brand_idx on public.jobs (brand_id, created_at desc);
create index jobs_created_idx on public.jobs (created_at desc);

-- Atomically claims up to p_limit ready jobs. Jobs stuck in "running" longer than
-- p_stale (crashed worker) are reclaimed.
create or replace function public.claim_jobs(p_limit integer, p_stale interval default interval '15 minutes')
returns setof public.jobs
language sql
security definer
set search_path = ''
as $$
  with candidates as (
    select j.id
    from public.jobs j
    where (j.status = 'pending' and j.run_after <= now())
       or (j.status = 'running' and j.locked_at < now() - p_stale)
    order by j.run_after
    limit p_limit
    for update skip locked
  )
  update public.jobs j
  set status = 'running', locked_at = now(), attempts = j.attempts + 1
  from candidates c
  where j.id = c.id
  returning j.*;
$$;

revoke execute on function public.claim_jobs(integer, interval) from public, anon, authenticated;

alter table public.jobs enable row level security;

create policy jobs_select on public.jobs
  for select to authenticated
  using (public.is_app_admin() or (brand_id is not null and public.is_brand_member(brand_id)));
-- Writes go through the service role only.
