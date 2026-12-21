-- Learning loop: A/B tests, learned rules, experiments, reports and alerts.

create table public.ab_tests (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid references public.content_items (id) on delete set null,
  video_id uuid references public.videos (id) on delete set null,
  kind text not null check (kind in ('title', 'thumbnail', 'combo')),
  -- [{label, title?, thumbnailConceptId?, watchTimeShare?}]
  variants jsonb not null default '[]'::jsonb,
  result jsonb,
  winner text,
  outcome text check (outcome in ('winner', 'preferred', 'same', 'inconclusive')),
  rule_ids uuid[] not null default '{}',
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.learned_rules (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  platform text,
  format text,
  scope text not null check (scope in ('topic', 'title', 'thumbnail', 'hook', 'script', 'visual', 'cadence')),
  -- stable identifier of the observed trait (e.g. thumbnail.faces>0) used to update rules
  trait_key text,
  statement text not null,
  metric text,
  niche_effect double precision,   -- log ratio
  niche_n integer not null default 0,
  niche_channels integer not null default 0,
  own_effect double precision,     -- log ratio
  own_n integer not null default 0,
  blended_effect double precision,
  ci_low double precision,
  ci_high double precision,
  confidence text not null default 'low' check (confidence in ('low', 'medium', 'high')),
  status text not null default 'hypothesis' check (status in ('hypothesis', 'confirmed', 'rejected')),
  source text not null default 'niche'
    check (source in ('niche', 'own', 'retention', 'ab_test', 'trial_reel', 'experiment', 'edit', 'manual')),
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger learned_rules_updated_at before update on public.learned_rules
  for each row execute function public.set_updated_at();

create unique index learned_rules_trait_idx on public.learned_rules
  (brand_id, scope, coalesce(platform, ''), coalesce(format, ''), trait_key)
  where trait_key is not null;
create index learned_rules_brand_idx on public.learned_rules (brand_id, scope, status);

create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  hypothesis text not null,
  variable text not null,
  variants jsonb not null default '[]'::jsonb,
  platform text,
  success_criterion text not null default '',
  start_at date,
  end_at date,
  status text not null default 'planned' check (status in ('planned', 'running', 'done', 'cancelled')),
  result jsonb,
  conclusion text,
  rule_id uuid references public.learned_rules (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger experiments_updated_at before update on public.experiments
  for each row execute function public.set_updated_at();

-- Rule status changes proposed by the monthly review, validated by the user.
create table public.rule_reviews (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  rule_id uuid not null references public.learned_rules (id) on delete cascade,
  proposed_status text not null check (proposed_status in ('hypothesis', 'confirmed', 'rejected')),
  reason text not null default '',
  decision text not null default 'pending' check (decision in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands (id) on delete cascade,
  kind text not null default 'weekly' check (kind in ('weekly', 'monthly')),
  period_start date not null,
  period_end date not null,
  content_md text not null default '',
  data jsonb not null default '{}'::jsonb,
  verification jsonb,
  created_at timestamptz not null default now()
);

create index reports_brand_idx on public.reports (brand_id, period_end desc);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands (id) on delete cascade,
  kind text not null
    check (kind in ('own_outperform', 'own_underperform', 'tracked_outlier', 'token_expired',
                    'quota_near_limit', 'strong_opportunity', 'winner_reference', 'job_failed')),
  title text not null,
  body text not null default '',
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index alerts_open_idx on public.alerts (brand_id, created_at desc) where resolved_at is null;

alter table public.ab_tests enable row level security;
alter table public.learned_rules enable row level security;
alter table public.experiments enable row level security;
alter table public.rule_reviews enable row level security;
alter table public.reports enable row level security;
alter table public.alerts enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['ab_tests', 'learned_rules', 'experiments', 'rule_reviews']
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

create policy reports_select on public.reports
  for select to authenticated
  using ((brand_id is not null and public.is_brand_member(brand_id)) or (brand_id is null and public.is_app_admin()));

create policy alerts_select on public.alerts
  for select to authenticated
  using ((brand_id is not null and public.is_brand_member(brand_id)) or (brand_id is null and public.is_app_admin()));
create policy alerts_update on public.alerts
  for update to authenticated
  using ((brand_id is not null and public.is_brand_editor(brand_id)) or (brand_id is null and public.is_app_admin()))
  with check ((brand_id is not null and public.is_brand_editor(brand_id)) or (brand_id is null and public.is_app_admin()));
