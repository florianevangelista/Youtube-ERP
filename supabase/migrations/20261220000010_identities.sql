-- Writing and visual identities (versioned, validated by the user) and format templates.

create table public.identities (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  kind text not null check (kind in ('writing', 'visual')),
  version integer not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived', 'rejected')),
  -- generated | edited | proposed (from edit learning or learned rules)
  origin text not null default 'generated' check (origin in ('generated', 'edited', 'proposed')),
  profile jsonb not null default '{}'::jsonb,
  stylometrics jsonb,
  source_item_ids uuid[] not null default '{}',
  change_summary text,
  active boolean not null default false,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, kind, version)
);

create trigger identities_updated_at before update on public.identities
  for each row execute function public.set_updated_at();

-- Only one active version per brand and kind.
create unique index identities_one_active_idx on public.identities (brand_id, kind) where active;

create table public.format_templates (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  format text not null check (format in ('youtube_long', 'short', 'reel', 'tiktok', 'carousel')),
  name text not null,
  -- ordered blocks: [{id, name, role, targetSeconds, rules[]}]
  blocks jsonb not null default '[]'::jsonb,
  words_per_minute integer,
  is_default boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger format_templates_updated_at before update on public.format_templates
  for each row execute function public.set_updated_at();

create unique index format_templates_default_idx on public.format_templates (brand_id, format) where is_default;

alter table public.identities enable row level security;
alter table public.format_templates enable row level security;

create policy identities_select on public.identities
  for select to authenticated using (public.is_brand_member(brand_id));
create policy identities_write on public.identities
  for all to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id));

create policy format_templates_select on public.format_templates
  for select to authenticated using (public.is_brand_member(brand_id));
create policy format_templates_write on public.format_templates
  for all to authenticated using (public.is_brand_editor(brand_id)) with check (public.is_brand_editor(brand_id));
