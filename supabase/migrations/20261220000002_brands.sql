-- Brands, membership and app administrators.
-- Every business table carries brand_id and is filtered through brand_members.

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  niche_description text not null default '',
  language text not null default 'fr',
  niche_embedding extensions.vector(1024),
  -- watch weights, thresholds, blending k, half-life, available production means...
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger brands_updated_at before update on public.brands
  for each row execute function public.set_updated_at();

create table public.brand_members (
  brand_id uuid not null references public.brands (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (brand_id, user_id)
);

create index brand_members_user_idx on public.brand_members (user_id);

-- Users allowed to see global settings (quotas, jobs, LLM costs).
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_brand_member(p_brand_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.brand_members m
    where m.brand_id = p_brand_id and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_brand_editor(p_brand_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.brand_members m
    where m.brand_id = p_brand_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'editor')
  );
$$;

create or replace function public.is_brand_owner(p_brand_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.brand_members m
    where m.brand_id = p_brand_id
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins a where a.user_id = (select auth.uid()));
$$;

-- Creates a brand and makes the caller its owner. The very first user to create
-- a brand also becomes app administrator (single-user app bootstrap).
create or replace function public.create_brand(
  p_name text,
  p_niche_description text default '',
  p_language text default 'fr'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_brand uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.brands (name, niche_description, language)
  values (p_name, coalesce(p_niche_description, ''), coalesce(nullif(p_language, ''), 'fr'))
  returning id into v_brand;

  insert into public.brand_members (brand_id, user_id, role) values (v_brand, v_user, 'owner');

  if not exists (select 1 from public.app_admins) then
    insert into public.app_admins (user_id) values (v_user);
  end if;

  return v_brand;
end;
$$;

revoke execute on function public.create_brand(text, text, text) from public, anon;
grant execute on function public.create_brand(text, text, text) to authenticated;

alter table public.brands enable row level security;
alter table public.brand_members enable row level security;
alter table public.app_admins enable row level security;

create policy brands_select on public.brands
  for select to authenticated using (public.is_brand_member(id));
create policy brands_update on public.brands
  for update to authenticated using (public.is_brand_editor(id)) with check (public.is_brand_editor(id));
create policy brands_delete on public.brands
  for delete to authenticated using (public.is_brand_owner(id));
-- No insert policy: brands are created through create_brand().

create policy brand_members_select on public.brand_members
  for select to authenticated using (user_id = (select auth.uid()) or public.is_brand_member(brand_id));
create policy brand_members_insert on public.brand_members
  for insert to authenticated with check (public.is_brand_owner(brand_id));
create policy brand_members_delete on public.brand_members
  for delete to authenticated using (public.is_brand_owner(brand_id));

create policy app_admins_select on public.app_admins
  for select to authenticated using (user_id = (select auth.uid()));
