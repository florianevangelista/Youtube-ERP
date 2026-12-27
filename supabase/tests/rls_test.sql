-- Brand isolation, shared catalog and quota guarantees.
-- Run with: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

-- Two users, each owning one brand.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local', 'authenticated', 'authenticated');

create temporary table ids (k text primary key, v uuid) on commit drop;
grant all on ids to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
insert into ids values ('brand_a', public.create_brand('Marque A', 'niche A', 'fr'));
insert into public.content_items (brand_id, working_title)
  select v, 'Idée A' from ids where k = 'brand_a';

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
insert into ids values ('brand_b', public.create_brand('Marque B', 'niche B', 'fr'));
insert into public.content_items (brand_id, working_title)
  select v, 'Idée B' from ids where k = 'brand_b';

reset role;

-- Shared catalog: one channel followed by both brands, one followed by B only.
insert into public.source_channels (id, platform, external_id, handle) values
  ('00000000-0000-0000-0000-00000000c001', 'youtube', 'UC_shared', 'shared'),
  ('00000000-0000-0000-0000-00000000c002', 'youtube', 'UC_b_only', 'bonly');
insert into public.tracked_sources (brand_id, channel_id, platform)
  select v, '00000000-0000-0000-0000-00000000c001', 'youtube' from ids where k in ('brand_a', 'brand_b');
insert into public.tracked_sources (brand_id, channel_id, platform)
  select v, '00000000-0000-0000-0000-00000000c002', 'youtube' from ids where k = 'brand_b';
insert into public.videos (channel_id, platform, external_id, published_at) values
  ('00000000-0000-0000-0000-00000000c001', 'youtube', 'vid_old', '2026-08-23T23:59:59Z'),
  ('00000000-0000-0000-0000-00000000c001', 'youtube', 'vid_new', '2026-08-24T00:00:00Z'),
  ('00000000-0000-0000-0000-00000000c002', 'youtube', 'vid_b', '2026-09-01T00:00:00Z');

-- A connected account of brand A with an encrypted token.
insert into public.platform_accounts (id, brand_id, platform, external_id, auth_method)
  select '00000000-0000-0000-0000-00000000d001', v, 'youtube', 'UC_own_a', 'google_oauth' from ids where k = 'brand_a';
insert into public.oauth_tokens (platform_account_id, access_token_enc)
  values ('00000000-0000-0000-0000-00000000d001', 'enc');

select throws_ok(
  $$insert into public.source_channels (platform, external_id) values ('youtube', 'UC_shared')$$,
  '23505', null, 'a public channel exists only once in the catalog'
);

select is(
  (select view_era from public.videos where external_id = 'vid_old'), 'pre_2026_08_24',
  'video published before 2026-08-24 is in the old view era'
);
select is(
  (select view_era from public.videos where external_id = 'vid_new'), 'post_2026_08_24',
  'video published on 2026-08-24 is in the new view era'
);

-- Quota: reservations never exceed the limit.
select ok(public.consume_api_quota('test_quota', 60, 100), 'first reservation within the limit succeeds');
select ok(not public.consume_api_quota('test_quota', 50, 100), 'reservation beyond the limit is refused');
select is(
  (select units from public.api_usage where key = 'test_quota'), 60,
  'a refused reservation consumes nothing'
);

-- As user A.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select results_eq(
  'select name from public.brands', $$values ('Marque A')$$,
  'user A sees only brand A'
);
select results_eq(
  'select working_title from public.content_items', $$values ('Idée A')$$,
  'user A sees only the content of brand A'
);
select throws_ok(
  $$insert into public.content_items (brand_id, working_title)
    select v, 'intrusion' from ids where k = 'brand_b'$$,
  '42501', null, 'user A cannot write into brand B'
);
select is(
  (select count(*)::int from public.source_channels), 1,
  'user A sees the shared channel but not the channel followed by B only'
);
select is(
  (select count(*)::int from public.videos), 2,
  'user A sees only the videos of channels the brand follows'
);
select is(
  (select count(*)::int from public.oauth_tokens), 0,
  'OAuth tokens are never readable from a user session'
);

-- As user B.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (select count(*)::int from public.platform_accounts), 0,
  'user B cannot see the connected accounts of brand A'
);
select is(
  (select count(*)::int from public.videos), 3,
  'user B sees the shared and its own followed videos'
);

reset role;

-- One live account per brand and platform.
select throws_ok(
  $$insert into public.platform_accounts (brand_id, platform, external_id, auth_method)
    select v, 'youtube', 'UC_second_a', 'google_oauth' from ids where k = 'brand_a'$$,
  '23505', null, 'a brand cannot have two connected YouTube channels'
);
select ok(
  not public.move_disconnected_account('00000000-0000-0000-0000-00000000d001', (select v from ids where k = 'brand_b')),
  'a connected account cannot move to another brand'
);
insert into public.account_daily_metrics (brand_id, platform_account_id, day, views)
  select v, '00000000-0000-0000-0000-00000000d001', '2026-12-01', 5 from ids where k = 'brand_a';
update public.platform_accounts set status = 'disconnected' where id = '00000000-0000-0000-0000-00000000d001';
select ok(
  public.move_disconnected_account('00000000-0000-0000-0000-00000000d001', (select v from ids where k = 'brand_b')),
  'a disconnected account can move to another brand'
);
select is(
  (select brand_id from public.account_daily_metrics where platform_account_id = '00000000-0000-0000-0000-00000000d001'),
  (select v from ids where k = 'brand_b'),
  'its private metrics follow it'
);

-- Video imports: private to the brand, analysis readable through the import.
insert into public.library_imports (id, brand_id, video_id, source_url)
  select '00000000-0000-0000-0000-00000000e001', i.v, v.id, 'https://www.youtube.com/watch?v=vid_b'
  from ids i, public.videos v where i.k = 'brand_a' and v.external_id = 'vid_b';
insert into public.video_breakdowns (video_id, analysis, model, prompt_version)
  select id, '{}'::jsonb, 'test', 1 from public.videos where external_id in ('vid_b', 'vid_new');
insert into public.library_items (brand_id, type, import_id)
  select v, 'script', '00000000-0000-0000-0000-00000000e001' from ids where k = 'brand_a';
select throws_ok(
  $$insert into public.library_items (brand_id, type, import_id)
    select v, 'script', '00000000-0000-0000-0000-00000000e001' from ids where k = 'brand_a'$$,
  '23505', null, 'an import never files the same kind of item twice'
);
delete from public.tracked_sources where channel_id = '00000000-0000-0000-0000-00000000c002';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*)::int from public.video_breakdowns), 2,
  'a brand reads the analysis of the videos it imported or follows'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (select count(*)::int from public.library_imports), 0,
  'user B cannot see the imports of brand A'
);
select is(
  (select count(*)::int from public.video_breakdowns), 1,
  'user B cannot see the analysis of a video only brand A imported'
);
reset role;

select * from finish();
rollback;
