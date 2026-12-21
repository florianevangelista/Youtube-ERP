-- Shared catalog of public channels/accounts. Public data is collected once per
-- channel, whatever the number of brands that follow it: no duplicates and no
-- quota spent twice. Brands reach it through tracked_sources (competitors) or
-- platform_accounts (their own accounts); RLS enforces that path.

create table public.source_channels (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  external_id text not null,
  handle text,
  display_name text,
  avatar_url text,
  follower_count bigint,
  media_count bigint,
  -- micro <10k | small 10k-100k | mid 100k-1M | large >1M
  size_class text check (size_class in ('micro', 'small', 'mid', 'large')),
  uploads_playlist_id text,
  metadata jsonb not null default '{}'::jsonb,
  last_collected_at timestamptz,
  collect_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, external_id)
);

create trigger source_channels_updated_at before update on public.source_channels
  for each row execute function public.set_updated_at();

create index source_channels_handle_idx on public.source_channels (platform, lower(handle));

-- Accounts owned by a brand (connected through OAuth). An external account
-- belongs to a single brand.
create table public.platform_accounts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  external_id text not null,
  channel_id uuid references public.source_channels (id) on delete set null,
  handle text,
  display_name text,
  account_type text, -- creator / business
  auth_method text not null
    check (auth_method in ('google_oauth', 'facebook_login', 'tiktok_login_kit', 'tiktok_business')),
  status text not null default 'active' check (status in ('active', 'expired', 'error', 'disconnected')),
  status_detail text,
  metadata jsonb not null default '{}'::jsonb,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, external_id, auth_method)
);

create trigger platform_accounts_updated_at before update on public.platform_accounts
  for each row execute function public.set_updated_at();

create index platform_accounts_brand_idx on public.platform_accounts (brand_id);
create index platform_accounts_channel_idx on public.platform_accounts (channel_id);

-- Encrypted OAuth tokens. Never readable from the browser: RLS is enabled with
-- no policy, only the service role (server code) can read them.
create table public.oauth_tokens (
  platform_account_id uuid primary key references public.platform_accounts (id) on delete cascade,
  access_token_enc text not null,
  refresh_token_enc text,
  expires_at timestamptz,
  refresh_expires_at timestamptz,
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger oauth_tokens_updated_at before update on public.oauth_tokens
  for each row execute function public.set_updated_at();

-- Competitor channels followed by a brand.
create table public.tracked_sources (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  channel_id uuid not null references public.source_channels (id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  origin text not null default 'manual' check (origin in ('manual', 'discovered')),
  active boolean not null default true,
  notes text,
  added_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (brand_id, channel_id)
);

create index tracked_sources_channel_idx on public.tracked_sources (channel_id) where active;

-- A channel is readable by a user when one of their brands tracks or owns it.
create or replace function public.can_read_channel(p_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tracked_sources t
    join public.brand_members m on m.brand_id = t.brand_id
    where t.channel_id = p_channel_id and m.user_id = (select auth.uid())
  ) or exists (
    select 1 from public.platform_accounts a
    join public.brand_members m on m.brand_id = a.brand_id
    where a.channel_id = p_channel_id and m.user_id = (select auth.uid())
  );
$$;

alter table public.source_channels enable row level security;
alter table public.platform_accounts enable row level security;
alter table public.oauth_tokens enable row level security;
alter table public.tracked_sources enable row level security;

create policy source_channels_select on public.source_channels
  for select to authenticated using (public.can_read_channel(id));

create policy platform_accounts_select on public.platform_accounts
  for select to authenticated using (public.is_brand_member(brand_id));
create policy platform_accounts_update on public.platform_accounts
  for update to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id));
create policy platform_accounts_delete on public.platform_accounts
  for delete to authenticated using (public.is_brand_editor(brand_id));

create policy tracked_sources_select on public.tracked_sources
  for select to authenticated using (public.is_brand_member(brand_id));
create policy tracked_sources_update on public.tracked_sources
  for update to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id));
create policy tracked_sources_delete on public.tracked_sources
  for delete to authenticated using (public.is_brand_editor(brand_id));
