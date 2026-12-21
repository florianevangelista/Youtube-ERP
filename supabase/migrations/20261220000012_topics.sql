-- Topic clusters and opportunities, computed per brand by the watch module.

create table public.topic_clusters (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  label text not null default '',
  centroid extensions.vector(1024),
  size integer not null default 0,
  stats jsonb not null default '{}'::jsonb,
  ignored_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger topic_clusters_updated_at before update on public.topic_clusters
  for each row execute function public.set_updated_at();

create index topic_clusters_brand_idx on public.topic_clusters (brand_id);

create table public.video_topics (
  brand_id uuid not null references public.brands (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  cluster_id uuid not null references public.topic_clusters (id) on delete cascade,
  similarity double precision not null,
  primary key (brand_id, video_id)
);

create index video_topics_cluster_idx on public.video_topics (cluster_id);

create table public.topic_opportunities (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  cluster_id uuid not null references public.topic_clusters (id) on delete cascade,
  platform text not null,
  score double precision not null,
  components jsonb not null default '{}'::jsonb,
  evidence_video_ids uuid[] not null default '{}',
  common_traits jsonb,
  suggested_formats text[] not null default '{}',
  suggested_angle jsonb,
  status text not null default 'open' check (status in ('open', 'ignored', 'used', 'stale')),
  computed_at timestamptz not null default now(),
  unique (brand_id, cluster_id, platform)
);

create index topic_opportunities_brand_idx on public.topic_opportunities (brand_id, platform, score desc);

alter table public.content_items
  add constraint content_items_topic_opportunity_fk
  foreign key (topic_opportunity_id) references public.topic_opportunities (id) on delete set null;

alter table public.topic_clusters enable row level security;
alter table public.video_topics enable row level security;
alter table public.topic_opportunities enable row level security;

create policy topic_clusters_select on public.topic_clusters
  for select to authenticated using (public.is_brand_member(brand_id));
create policy video_topics_select on public.video_topics
  for select to authenticated using (public.is_brand_member(brand_id));
create policy topic_opportunities_select on public.topic_opportunities
  for select to authenticated using (public.is_brand_member(brand_id));
create policy topic_opportunities_update on public.topic_opportunities
  for update to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id));

-- Nearest videos of the brand's niche (channels it tracks) to a query vector.
create or replace function public.match_niche_videos(
  p_brand_id uuid,
  p_embedding extensions.vector(1024),
  p_kind text default 'topic',
  p_limit integer default 20,
  p_format text default null,
  p_min_score double precision default null
)
returns table (video_id uuid, similarity double precision, score double precision)
language sql
stable
set search_path = public, extensions
as $$
  select v.id, 1 - (e.vector <=> p_embedding) as similarity, os.score
  from public.embeddings e
  join public.videos v on v.id = e.entity_id
  left join public.outlier_scores os
    on os.video_id = v.id and os.age_point = (
      select o2.age_point from public.outlier_scores o2
      where o2.video_id = v.id
      order by case o2.age_point when 'd7' then 1 when 'd30' then 2 when 'current_band' then 3 when 'd3' then 4 else 5 end
      limit 1)
  where e.entity_type = 'video' and e.kind = p_kind
    and exists (
      select 1 from public.tracked_sources t
      where t.brand_id = p_brand_id and t.active and t.channel_id = v.channel_id
    )
    and (v.platform <> 'youtube' or v.view_era = 'post_2026_08_24')
    and (p_format is null or v.format = p_format)
    and (p_min_score is null or os.score >= p_min_score)
  order by e.vector <=> p_embedding
  limit p_limit;
$$;
