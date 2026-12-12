-- ════════════════════════════════════════════════════════════════════
-- 0002 — "Coming soon" for new shops
--
-- A new shop stays hidden behind a "Coming soon" page until the owner
-- finishes admin → Setup and clicks "Open my store"
-- (site_config key store_launch_status: 'coming_soon' or 'live').
--
-- Only a BRAND-NEW database is marked "coming soon": no products, no
-- orders and no launch setting yet. A shop that already sells (like
-- SKSS) is never touched, and a missing setting always means "open".
-- Safe to run more than once.
-- ════════════════════════════════════════════════════════════════════

begin;

insert into public.site_config (key, value)
select 'store_launch_status', 'coming_soon'
where not exists (select 1 from public.site_config where key = 'store_launch_status')
  and not exists (select 1 from public.products)
  and not exists (select 1 from public.orders);

insert into public.bazaarly_schema_versions (version, name)
values ('0002', 'Coming soon for new shops')
on conflict (version) do nothing;

commit;
