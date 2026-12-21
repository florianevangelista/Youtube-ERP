-- Reference library, its passages, and the generic embeddings table.

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  platform text check (platform in ('youtube', 'instagram', 'tiktok')), -- null = all platforms
  type text not null
    check (type in ('script', 'hook', 'title', 'thumbnail', 'visual', 'topic', 'format', 'other')),
  title text not null default '',
  content_text text not null default '',
  file_path text,
  source_url text,
  tags text[] not null default '{}',
  notes text not null default '',
  is_winner boolean not null default false,
  linked_video_id uuid references public.videos (id) on delete set null,
  -- e.g. image description produced by Claude, stats of a linked video
  metadata jsonb not null default '{}'::jsonb,
  index_status text not null default 'pending' check (index_status in ('pending', 'indexed', 'error')),
  index_error text,
  fts tsvector generated always as (
    setweight(to_tsvector('french', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('french', coalesce(content_text, '')), 'B') ||
    setweight(to_tsvector('french', coalesce(notes, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger library_items_updated_at before update on public.library_items
  for each row execute function public.set_updated_at();

create index library_items_brand_idx on public.library_items (brand_id, type, created_at desc);
create index library_items_fts_idx on public.library_items using gin (fts);
create index library_items_tags_idx on public.library_items using gin (tags);

-- Passages of a library item (a script section, a paragraph, one hook...).
create table public.library_chunks (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  library_item_id uuid not null references public.library_items (id) on delete cascade,
  position integer not null,
  text text not null,
  fts tsvector generated always as (to_tsvector('french', text)) stored,
  created_at timestamptz not null default now(),
  unique (library_item_id, position)
);

create index library_chunks_brand_idx on public.library_chunks (brand_id);
create index library_chunks_fts_idx on public.library_chunks using gin (fts);

-- Generic embeddings. brand_id is set for brand-owned entities (library chunks,
-- contents, clusters...) and null for public entities (videos of the catalog).
create table public.embeddings (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands (id) on delete cascade,
  entity_type text not null
    check (entity_type in ('video', 'library_chunk', 'library_item', 'content_item', 'title_candidate', 'brand', 'topic_cluster', 'identity')),
  entity_id uuid not null,
  -- title | topic | passage | thumbnail | niche
  kind text not null check (kind in ('title', 'topic', 'passage', 'thumbnail', 'niche')),
  vector extensions.vector(1024) not null,
  model text not null,
  content_hash text,
  created_at timestamptz not null default now(),
  unique (entity_type, entity_id, kind)
);

create index embeddings_vector_idx on public.embeddings
  using hnsw (vector extensions.vector_cosine_ops);
create index embeddings_brand_kind_idx on public.embeddings (brand_id, entity_type, kind);
create index embeddings_entity_idx on public.embeddings (entity_id);

alter table public.library_items enable row level security;
alter table public.library_chunks enable row level security;
alter table public.embeddings enable row level security;

create policy library_items_select on public.library_items
  for select to authenticated using (public.is_brand_member(brand_id));
create policy library_items_insert on public.library_items
  for insert to authenticated with check (public.is_brand_editor(brand_id));
create policy library_items_update on public.library_items
  for update to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id));
create policy library_items_delete on public.library_items
  for delete to authenticated using (public.is_brand_editor(brand_id));

create policy library_chunks_select on public.library_chunks
  for select to authenticated using (public.is_brand_member(brand_id));

create policy embeddings_select on public.embeddings
  for select to authenticated
  using (
    (brand_id is not null and public.is_brand_member(brand_id))
    or (brand_id is null and entity_type = 'video' and public.can_read_video(entity_id))
  );

-- Private bucket for library files, path = <brand_id>/<item_id>/<file name>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('library', 'library', false, 52428800)
on conflict (id) do nothing;

create policy library_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'library' and public.is_brand_member(((storage.foldername(name))[1])::uuid));
create policy library_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'library' and public.is_brand_editor(((storage.foldername(name))[1])::uuid));
create policy library_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'library' and public.is_brand_editor(((storage.foldername(name))[1])::uuid));

-- Hybrid search over the library passages of one brand: full-text (French)
-- and vector similarity fused by reciprocal rank (k = 60).
create or replace function public.search_library(
  p_brand_id uuid,
  p_query text,
  p_embedding extensions.vector(1024) default null,
  p_types text[] default null,
  p_platform text default null,
  p_winners_only boolean default false,
  p_limit integer default 20
)
returns table (
  chunk_id uuid,
  library_item_id uuid,
  chunk_text text,
  item_title text,
  item_type text,
  item_platform text,
  is_winner boolean,
  similarity double precision,
  text_rank double precision,
  score double precision
)
language sql
stable
set search_path = public, extensions
as $$
  with eligible as (
    select c.id, c.library_item_id, c.text, c.fts, i.title, i.type, i.platform, i.is_winner
    from public.library_chunks c
    join public.library_items i on i.id = c.library_item_id
    where c.brand_id = p_brand_id
      and i.brand_id = p_brand_id
      and (p_types is null or i.type = any (p_types))
      and (p_platform is null or i.platform is null or i.platform = p_platform)
      and (not p_winners_only or i.is_winner)
  ),
  vec as (
    select e2.id, 1 - (emb.vector <=> p_embedding) as similarity,
           row_number() over (order by emb.vector <=> p_embedding) as rnk
    from eligible e2
    join public.embeddings emb
      on emb.entity_type = 'library_chunk' and emb.entity_id = e2.id and emb.kind = 'passage'
    where p_embedding is not null
    order by emb.vector <=> p_embedding
    limit 200
  ),
  txt as (
    select e3.id,
           ts_rank_cd(e3.fts, websearch_to_tsquery('french', p_query)) as text_rank,
           row_number() over (order by ts_rank_cd(e3.fts, websearch_to_tsquery('french', p_query)) desc) as rnk
    from eligible e3
    where coalesce(trim(p_query), '') <> ''
      and e3.fts @@ websearch_to_tsquery('french', p_query)
    limit 200
  )
  select e.id, e.library_item_id, e.text, e.title, e.type, e.platform, e.is_winner,
         vec.similarity, txt.text_rank,
         coalesce(1.0 / (60 + vec.rnk), 0) + coalesce(1.0 / (60 + txt.rnk), 0)
           + case when e.is_winner then 0.002 else 0 end as score
  from eligible e
  left join vec on vec.id = e.id
  left join txt on txt.id = e.id
  where vec.id is not null or txt.id is not null
  order by score desc
  limit p_limit;
$$;
