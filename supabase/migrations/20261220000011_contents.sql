-- The central "Content" object and everything produced for it.

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  working_title text not null,
  status text not null default 'idea'
    check (status in ('idea', 'scripting', 'packaging', 'visuals', 'ready', 'published', 'analyzed')),
  format text not null default 'short' check (format in ('long', 'short')),
  target_platforms text[] not null default '{youtube}',
  topic_opportunity_id uuid,
  -- topic, angle, avatar, proofs, CTA, facts... and the validated preparation (block 0)
  brief jsonb not null default '{}'::jsonb,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger content_items_updated_at before update on public.content_items
  for each row execute function public.set_updated_at();

create index content_items_brand_idx on public.content_items (brand_id, status, position);

create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  version integer not null,
  origin text not null check (origin in ('generated', 'edited', 'final')),
  text text not null default '',
  -- blocks, hook variants, placeholders, checks, deliverable
  sections jsonb not null default '{}'::jsonb,
  critique jsonb,
  model text,
  prompt_version integer,
  created_at timestamptz not null default now(),
  unique (content_item_id, version)
);

create index scripts_content_idx on public.scripts (content_item_id, version desc);

create table public.title_candidates (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  batch_id uuid not null,
  text text not null,
  structure text,
  kind text not null default 'title' check (kind in ('title', 'hook_text')),
  status text not null default 'kept' check (status in ('kept', 'rejected')),
  reject_reason text,
  promise_kept boolean,
  promise_reason text,
  predicted_score double precision,
  confidence text check (confidence in ('low', 'medium', 'high')),
  scoring_method text,
  rank integer,
  selected boolean not null default false,
  ab_variant text,
  created_at timestamptz not null default now()
);

create index title_candidates_content_idx on public.title_candidates (content_item_id, batch_id);

create table public.thumbnail_concepts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  batch_id uuid not null,
  brief jsonb not null,
  sketch_svg text,
  image_path text,
  checks jsonb,
  selected boolean not null default false,
  ab_variant text,
  created_at timestamptz not null default now()
);

create index thumbnail_concepts_content_idx on public.thumbnail_concepts (content_item_id);

create table public.visual_plans (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  script_id uuid references public.scripts (id) on delete set null,
  version integer not null,
  segments jsonb not null default '[]'::jsonb,
  checks jsonb,
  created_at timestamptz not null default now(),
  unique (content_item_id, version)
);

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  platform_account_id uuid references public.platform_accounts (id) on delete set null,
  video_id uuid references public.videos (id) on delete set null,
  published_at timestamptz,
  is_trial_reel boolean not null default false,
  created_at timestamptz not null default now(),
  unique (content_item_id, video_id)
);

create index publications_video_idx on public.publications (video_id);

create table public.edit_diffs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  generated_script_id uuid not null references public.scripts (id) on delete cascade,
  final_script_id uuid not null references public.scripts (id) on delete cascade,
  diff_summary jsonb not null default '{}'::jsonb,
  applied_identity_version integer,
  created_at timestamptz not null default now()
);

create index edit_diffs_brand_idx on public.edit_diffs (brand_id, created_at desc);

alter table public.content_items enable row level security;
alter table public.scripts enable row level security;
alter table public.title_candidates enable row level security;
alter table public.thumbnail_concepts enable row level security;
alter table public.visual_plans enable row level security;
alter table public.publications enable row level security;
alter table public.edit_diffs enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['content_items', 'scripts', 'title_candidates', 'thumbnail_concepts',
                           'visual_plans', 'publications', 'edit_diffs']
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_brand_member(brand_id))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id))',
      t || '_write', t);
  end loop;
end;
$$;
