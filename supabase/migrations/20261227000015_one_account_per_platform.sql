-- A brand is one YouTube channel plus optional Instagram and TikTok accounts:
-- at most one live connection per brand and connector. Disconnected accounts
-- stay as history and do not count.
create unique index platform_accounts_one_live_per_brand
  on public.platform_accounts (brand_id, platform, auth_method)
  where status <> 'disconnected';

-- Moves a disconnected account to another brand, with its private metrics, so
-- that a channel connected to the wrong brand can be connected to the right one.
-- Returns false when the account is still connected. Server only.
create or replace function public.move_disconnected_account(p_account_id uuid, p_brand_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.platform_accounts
    set brand_id = p_brand_id
    where id = p_account_id and status = 'disconnected';
  if not found then
    return false;
  end if;
  update public.account_daily_metrics
    set brand_id = p_brand_id
    where platform_account_id = p_account_id;
  update public.own_video_metrics m
    set brand_id = p_brand_id
    from public.videos v
    where v.id = m.video_id and v.platform_account_id = p_account_id;
  return true;
end;
$$;

revoke execute on function public.move_disconnected_account(uuid, uuid) from public, anon, authenticated;
grant execute on function public.move_disconnected_account(uuid, uuid) to service_role;
