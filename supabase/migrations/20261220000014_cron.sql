-- Recurring jobs: pg_cron queues the periodic jobs and calls the worker route.
-- The worker URL and its secret come from Supabase Vault (never from git):
--   select vault.create_secret('https://<app>/api/worker', 'worker_url');
--   select vault.create_secret('<CRON_SECRET value>', 'cron_secret');

create or replace function public.enqueue_job(p_type text, p_payload jsonb default '{}'::jsonb, p_dedupe_key text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.jobs (type, payload, dedupe_key)
  values (p_type, coalesce(p_payload, '{}'::jsonb), p_dedupe_key)
  on conflict (dedupe_key) where dedupe_key is not null and status in ('pending', 'running')
  do nothing;
$$;

revoke execute on function public.enqueue_job(text, jsonb, text) from public, anon, authenticated;

-- Calls the worker route if Vault holds its URL and secret.
create or replace function public.call_worker()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'worker_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  if v_url is null or v_secret is null then
    return;
  end if;
  -- Only call when there is something to do.
  if not exists (
    select 1 from public.jobs
    where (status = 'pending' and run_after <= now())
       or (status = 'running' and locked_at < now() - interval '15 minutes')
  ) then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 5000
  );
end;
$$;

revoke execute on function public.call_worker() from public, anon, authenticated;

select cron.schedule('worker-tick', '* * * * *', $$select public.call_worker()$$);
select cron.schedule('snapshots-due', '*/15 * * * *',
  $$select public.enqueue_job('snapshots.due', '{}'::jsonb, 'snapshots.due')$$);
select cron.schedule('daily-fanout', '17 5 * * *',
  $$select public.enqueue_job('scheduler.daily', '{}'::jsonb, 'scheduler.daily:' || current_date)$$);
select cron.schedule('weekly-fanout', '7 6 * * 1',
  $$select public.enqueue_job('scheduler.weekly', '{}'::jsonb, 'scheduler.weekly:' || current_date)$$);
select cron.schedule('monthly-fanout', '37 6 1 * *',
  $$select public.enqueue_job('scheduler.monthly', '{}'::jsonb, 'scheduler.monthly:' || current_date)$$);
-- Keep the jobs table small: drop finished jobs after 30 days.
select cron.schedule('jobs-cleanup', '43 3 * * *',
  $$delete from public.jobs where status in ('done', 'cancelled') and finished_at < now() - interval '30 days'$$);
