-- ⚠️ OLD FILE — REPLACED by supabase/install.sql (December 2026).
--    Everything below is already inside install.sql. Do not run this
--    file on a new shop; it is kept only for reference.
-- =====================================================================
-- SKSS security fix: database access rules (row level security)
-- Run once in Supabase -> SQL Editor, AFTER the tables in SETUP.md exist.
-- Safe to run again.
--
-- What it fixes:
--   1. Policies named "Service role ..." used `using (true)` without a role,
--      so they applied to EVERYONE, including visitors who are not logged in.
--      The service role never needed them: it bypasses row level security.
--   2. site_config was readable by anyone, including payment, email, SMS
--      and database secret keys stored there.
--   3. A customer could change their own profile role to 'admin'.
--   4. Tables added after SETUP.md (weavers, occasions, ...) get rules too.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Helper functions
-- ---------------------------------------------------------------------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('staff', 'manager', 'admin', 'superadmin')
      and coalesce(is_blocked, false) = false
  );
$$;

create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'superadmin'
      and coalesce(is_blocked, false) = false
  );
$$;

revoke all on function public.is_staff() from public;
revoke all on function public.is_superadmin() from public;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_superadmin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Remove the policies that were open to everyone
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and policyname in ('Service role full access', 'Service role write', 'Service role read')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

drop policy if exists "Public read" on public.site_config;

-- ---------------------------------------------------------------------
-- 3. Admin panel access: logged-in, unblocked staff only
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'categories', 'products', 'product_images', 'product_variants',
    'carts', 'addresses', 'wishlists', 'orders', 'order_items', 'coupons',
    'reviews', 'banners', 'site_config', 'admin_notifications',
    'contact_messages', 'newsletter_subscribers', 'restock_requests',
    'audit_logs', 'occasions', 'fabric_guides', 'lookbook_photos',
    'flash_sales', 'flash_sale_products', 'weavers', 'catalogue_sessions'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists "Staff full access" on public.%I', t);
      execute format(
        'create policy "Staff full access" on public.%I for all to authenticated '
        'using (public.is_staff()) with check (public.is_staff())', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Public content tables added after SETUP.md: anyone may read,
--    only staff (above) or the server may write
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['occasions', 'fabric_guides', 'lookbook_photos',
                           'flash_sales', 'flash_sale_products', 'weavers']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "Public read" on public.%I', t);
      execute format('create policy "Public read" on public.%I for select using (true)', t);
    end if;
  end loop;
end $$;

-- catalogue_sessions holds visitor names and phone numbers:
-- visitors may add a session, but only staff may read them.
do $$
begin
  if to_regclass('public.catalogue_sessions') is not null then
    execute 'drop policy if exists "Anyone can start a session" on public.catalogue_sessions';
    execute 'create policy "Anyone can start a session" on public.catalogue_sessions for insert with check (true)';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. Settings: the public may read only non-secret settings
--    (brand name, shipping charges, support email, ...).
--    Anything that looks like a key, secret, password or token,
--    and every setup_* setting, is hidden from the public.
-- ---------------------------------------------------------------------
drop policy if exists "Public read non-secret settings" on public.site_config;
create policy "Public read non-secret settings" on public.site_config
  for select using (
    not (
         key like 'setup\_%'
      or key like '%\_key'
      or key like '%secret%'
      or key like '%password%'
      or key like '%token%'
      or key in ('shiprocket_email')
    )
  );

-- The database master key must never be stored in a table.
-- It belongs only in Vercel -> Settings -> Environment Variables.
delete from public.site_config where key = 'setup_supabase_service_role_key';

-- ---------------------------------------------------------------------
-- 6. Customers may create their own profile, but can never give
--    themselves a staff role or unblock themselves.
-- ---------------------------------------------------------------------
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

-- Not "security definer": current_user must be the caller's role.
create or replace function public.protect_profile_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Only website visitors and logged-in customers are restricted.
  -- The server (service_role), the SQL editor and superadmins may change anything.
  if current_user not in ('anon', 'authenticated') or public.is_superadmin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.role := 'customer';
    new.is_blocked := false;
  elsif new.role is distinct from old.role
     or new.is_blocked is distinct from old.is_blocked then
    raise exception 'You are not allowed to change role or blocked status';
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_columns on public.profiles;
create trigger protect_profile_columns
  before insert or update on public.profiles
  for each row execute function public.protect_profile_columns();

commit;

-- ---------------------------------------------------------------------
-- Check: list every rule now in place. Nothing below should say
-- "Service role ..." and site_config should not have "Public read".
-- ---------------------------------------------------------------------
select tablename, policyname, roles, cmd
from pg_policies where schemaname = 'public'
order by tablename, policyname;
