-- Daily API quota counter, per quota key (youtube, youtube_search, instagram, tiktok...).
-- YouTube resets its quota at midnight Pacific time, hence the per-key time zone.

create table public.api_usage (
  key text not null,
  day date not null,
  units integer not null default 0 check (units >= 0),
  calls integer not null default 0 check (calls >= 0),
  updated_at timestamptz not null default now(),
  primary key (key, day)
);

-- Reserves p_units for today if the total stays within p_limit.
-- Returns true when the reservation succeeded, false when it would exceed the limit.
create or replace function public.consume_api_quota(
  p_key text,
  p_units integer,
  p_limit integer,
  p_tz text default 'America/Los_Angeles'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone p_tz)::date;
  v_ok boolean := false;
begin
  if p_units < 0 then
    raise exception 'units must be positive';
  end if;
  if p_units > p_limit then
    return false;
  end if;

  insert into public.api_usage as u (key, day, units, calls, updated_at)
  values (p_key, v_day, p_units, 1, now())
  on conflict (key, day) do update
    set units = u.units + excluded.units,
        calls = u.calls + 1,
        updated_at = now()
    where u.units + excluded.units <= p_limit
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;

revoke execute on function public.consume_api_quota(text, integer, integer, text) from public, anon, authenticated;

alter table public.api_usage enable row level security;

create policy api_usage_select on public.api_usage
  for select to authenticated using (public.is_app_admin());
