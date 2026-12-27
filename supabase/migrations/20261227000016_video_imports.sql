-- Library import from a video link: one link -> metadata, transcript, visual
-- style and structure, filed as several library items.

-- Analysis of a public video, shared between brands (like video_features):
-- a video already analysed for one brand is never analysed again for another.
create table public.video_breakdowns (
  video_id uuid primary key references public.videos (id) on delete cascade,
  analysis jsonb not null,
  -- false when the provider refused to return the transcript
  has_transcript boolean not null default true,
  model text not null,
  prompt_version integer not null,
  created_at timestamptz not null default now()
);

create table public.library_imports (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  source_url text not null,
  -- partial: metadata filed, but the video analysis did not succeed
  status text not null default 'pending' check (status in ('pending', 'done', 'partial')),
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, video_id)
);
create index library_imports_brand_idx on public.library_imports (brand_id, created_at desc);

alter table public.library_items
  add column import_id uuid references public.library_imports (id) on delete set null;
-- A re-run of the same import never files the same item twice.
create unique index library_items_import_type_idx on public.library_items (import_id, type) where import_id is not null;

alter table public.video_breakdowns enable row level security;
alter table public.library_imports enable row level security;

create policy library_imports_select on public.library_imports
  for select to authenticated using (public.is_brand_member(brand_id));
create policy video_breakdowns_select on public.video_breakdowns
  for select to authenticated using (
    public.can_read_video(video_id)
    or exists (
      select 1 from public.library_imports i
      where i.video_id = video_breakdowns.video_id and public.is_brand_member(i.brand_id)
    )
  );
-- Writes go through the service role only.
