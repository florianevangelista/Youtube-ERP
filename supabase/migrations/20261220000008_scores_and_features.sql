-- Outperformance scores (derived from public data) and Claude enrichment.

create table public.baselines (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.source_channels (id) on delete cascade,
  platform text not null,
  format text not null,
  view_era text, -- null outside YouTube
  -- d1 | d3 | d7 | d30 | current_band
  age_point text not null check (age_point in ('d1', 'd3', 'd7', 'd30', 'current_band')),
  -- views | engaged_views | velocity | engagement
  metric text not null default 'views',
  median_views double precision,
  p90_views double precision,
  n_videos integer not null default 0,
  computed_at timestamptz not null default now()
);

create unique index baselines_unique_idx on public.baselines
  (channel_id, format, coalesce(view_era, ''), age_point, metric);

create table public.outlier_scores (
  video_id uuid not null references public.videos (id) on delete cascade,
  age_point text not null check (age_point in ('d1', 'd3', 'd7', 'd30', 'current_band')),
  score double precision not null,
  size_class text,
  percentile_in_class double precision,
  baseline_id uuid references public.baselines (id) on delete set null,
  confidence text not null check (confidence in ('high', 'low', 'approx')),
  velocity_score double precision,
  engagement_score double precision,
  views_at_age double precision,
  computed_at timestamptz not null default now(),
  primary key (video_id, age_point)
);

create index outlier_scores_score_idx on public.outlier_scores (age_point, score desc);

create table public.video_features (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  features jsonb not null,
  model text not null,
  prompt_version integer not null,
  created_at timestamptz not null default now(),
  unique (video_id, prompt_version)
);

create index video_features_video_idx on public.video_features (video_id, created_at desc);

alter table public.baselines enable row level security;
alter table public.outlier_scores enable row level security;
alter table public.video_features enable row level security;

create policy baselines_select on public.baselines
  for select to authenticated using (public.can_read_channel(channel_id));
create policy outlier_scores_select on public.outlier_scores
  for select to authenticated using (public.can_read_video(video_id));
create policy video_features_select on public.video_features
  for select to authenticated using (public.can_read_video(video_id));
