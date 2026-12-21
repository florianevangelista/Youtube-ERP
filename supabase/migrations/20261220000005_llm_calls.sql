-- Log of every Claude call made through runPrompt().

create table public.llm_calls (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  model text not null,
  prompt_key text not null,
  prompt_version integer not null,
  status text not null default 'ok' check (status in ('ok', 'invalid_output', 'refused', 'error')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_estimate numeric(12, 6) not null default 0,
  duration_ms integer,
  attempts integer not null default 1,
  error text,
  brand_id uuid references public.brands (id) on delete set null,
  created_at timestamptz not null default now()
);

create index llm_calls_created_idx on public.llm_calls (created_at desc);
create index llm_calls_brand_idx on public.llm_calls (brand_id, created_at desc);

alter table public.llm_calls enable row level security;

create policy llm_calls_select on public.llm_calls
  for select to authenticated
  using (public.is_app_admin() or (brand_id is not null and public.is_brand_member(brand_id)));

-- Global app configuration editable from the global settings screen
-- (e.g. Claude model overrides per tier). Defaults live in environment variables.
create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_config enable row level security;

create policy app_config_select on public.app_config
  for select to authenticated using (public.is_app_admin());
