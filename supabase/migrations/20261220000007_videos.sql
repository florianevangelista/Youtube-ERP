-- Videos (shared public catalog), view snapshots and private metrics of the
-- brand's own videos.

create table public.videos (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.source_channels (id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  external_id text not null,
  -- set when the video belongs to a connected account of a brand
  platform_account_id uuid references public.platform_accounts (id) on delete set null,
  source_type text not null default 'tracked' check (source_type in ('own', 'tracked')),
  title text not null default '',
  description text not null default '',
  published_at timestamptz not null,
  duration_s integer,
  format text not null default 'long'
    check (format in ('long', 'short', 'live', 'reel', 'tiktok', 'carousel', 'post')),
  -- YouTube changed the definition of a public view on 2026-08-24 (00:00 UTC,
  -- epoch 1787529600). Computed by the database so no code can get it wrong.
  view_era text generated always as (
    case
      when platform <> 'youtube' then null
      when published_at < to_timestamp(1787529600) then 'pre_2026_08_24'
      else 'post_2026_08_24'
    end
  ) stored,
  width integer,
  height integer,
  thumbnail_url text,
  thumbnail_path text,
  permalink text,
  transcript text,
  raw jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  -- snapshot schedule: next capture due, null when tracking has stopped
  next_snapshot_at timestamptz,
  last_snapshot_at timestamptz,
  enriched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, external_id)
);

create trigger videos_updated_at before update on public.videos
  for each row execute function public.set_updated_at();

create index videos_channel_published_idx on public.videos (channel_id, published_at desc);
create index videos_next_snapshot_idx on public.videos (next_snapshot_at) where next_snapshot_at is not null;
create index videos_account_idx on public.videos (platform_account_id, published_at desc);
create index videos_unenriched_idx on public.videos (first_seen_at) where enriched_at is null;

create table public.video_snapshots (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  captured_at timestamptz not null default now(),
  age_hours numeric(10, 2) not null,
  views bigint not null default 0,
  engaged_views bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  created_at timestamptz not null default now()
);

create index video_snapshots_video_idx on public.video_snapshots (video_id, captured_at);

-- Private metrics of the brand's own videos (Analytics / Insights APIs).
-- kind = lifetime (refreshed daily) | d7 | d30 (frozen, with retention curve).
create table public.own_video_metrics (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  kind text not null default 'lifetime' check (kind in ('lifetime', 'd7', 'd30')),
  period_start date,
  period_end date,
  views bigint,
  impressions bigint,
  impressions_ctr numeric(8, 5),
  engaged_views bigint,
  watch_time_minutes numeric(14, 2),
  avg_view_duration_s numeric(10, 2),
  avg_view_pct numeric(8, 4),
  retention_curve jsonb,     -- 100 points (YouTube)
  relative_retention jsonb,
  reach bigint,
  avg_watch_time_s numeric(10, 2),
  total_watch_time_s numeric(16, 2),
  skip_rate numeric(8, 5),         -- Instagram
  full_watch_rate numeric(8, 5),   -- TikTok
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  reposts bigint,
  subscribers_gained bigint,
  traffic_sources jsonb,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (video_id, kind)
);

create index own_video_metrics_brand_idx on public.own_video_metrics (brand_id);

-- Daily account-level metrics of the brand's own accounts (for 28-day comparisons).
create table public.account_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  platform_account_id uuid not null references public.platform_accounts (id) on delete cascade,
  day date not null,
  views bigint,
  engaged_views bigint,
  watch_time_minutes numeric(14, 2),
  subscribers_gained bigint,
  subscribers_lost bigint,
  followers bigint,
  reach bigint,
  fetched_at timestamptz not null default now(),
  unique (platform_account_id, day)
);

create index account_daily_metrics_brand_idx on public.account_daily_metrics (brand_id, day);

create or replace function public.can_read_video(p_video_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_read_channel(v.channel_id) from public.videos v where v.id = p_video_id;
$$;

alter table public.videos enable row level security;
alter table public.video_snapshots enable row level security;
alter table public.own_video_metrics enable row level security;
alter table public.account_daily_metrics enable row level security;

create policy videos_select on public.videos
  for select to authenticated using (public.can_read_channel(channel_id));
create policy video_snapshots_select on public.video_snapshots
  for select to authenticated using (public.can_read_video(video_id));
create policy own_video_metrics_select on public.own_video_metrics
  for select to authenticated using (public.is_brand_member(brand_id));
create policy account_daily_metrics_select on public.account_daily_metrics
  for select to authenticated using (public.is_brand_member(brand_id));
