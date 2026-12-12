-- ════════════════════════════════════════════════════════════════════
-- Bazaarly online store — complete database setup (up to update 0002)
--
-- GENERATED FILE — do not edit by hand. Change or add files in
-- supabase/migrations/ and run:  node scripts/build-db-install.mjs
--
-- New shop:      paste this whole file into Supabase → SQL Editor → Run.
-- Existing shop: also safe; it adds only what is missing.
-- Check after:   select * from public.bazaarly_schema_versions order by version;
-- ════════════════════════════════════════════════════════════════════

-- ┌──────────────────────────────────────────────────────────────────
-- │ 0001_baseline.sql
-- └──────────────────────────────────────────────────────────────────
-- ════════════════════════════════════════════════════════════════════
-- 0001 — Baseline: the complete store database as of December 2026.
--
-- This one file replaces the four manual steps that used to be in
-- SETUP.md (1a tables, 1b functions, schema-additions.sql and
-- security-fix.sql) and ends in the same, secure state.
--
-- Safe to run on:
--   • a brand-new Supabase project (creates everything), and
--   • an existing store database set up from the old steps
--     (adds only what is missing; no data is deleted, apart from the
--     one setting that must never be stored, see section 8).
-- Safe to run more than once.
--
-- Rules for every migration file (see supabase/README.md):
--   1. It must be safe to run more than once ("if not exists" etc.).
--   2. It must never delete shop data unless the CEO has approved it.
--   3. Its last statement records it in public.bazaarly_schema_versions.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ── 1. Update tracking ─────────────────────────────────────────────
-- One row per database update this shop has had. Only the server and
-- the SQL editor can read it (row level security on, no rules).
create table if not exists public.bazaarly_schema_versions (
  version    text primary key,           -- '0001', '0002', ...
  name       text not null,              -- short description
  applied_at timestamptz not null default now(),
  applied_by text not null default current_user
);
alter table public.bazaarly_schema_versions enable row level security;

-- ── 2. Shared helper: keep updated_at current on every change ──────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── 3. Tables ──────────────────────────────────────────────────────

-- Profiles (one per login; extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, phone text, avatar_url text,
  role text default 'customer',
  is_blocked boolean default false,
  whatsapp_opted_in boolean default true,
  created_at timestamptz default now()
);

-- Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text unique not null,
  description text, image_url text, is_active boolean default true,
  display_order int default 0, created_at timestamptz default now()
);
-- Sitemap uses the last change date of each category
alter table public.categories add column if not exists updated_at timestamptz default now();

-- Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text unique not null,
  description text, fabric text, weave_type text, origin_region text,
  occasion text[], care_instructions text, blouse_included boolean default false,
  length numeric default 5.5, weight_grams int,
  category_id uuid references public.categories(id),
  original_price numeric not null, sale_price numeric,
  discount_percent numeric, gst_rate numeric default 5,
  is_featured boolean default false, is_bestseller boolean default false,
  is_active boolean default true, video_url text,
  average_rating numeric default 0, review_count int default 0,
  custom_fields jsonb default '{}',
  created_at timestamptz default now(), updated_at timestamptz default now()
);
-- Products can be hidden from the swipe catalogue
alter table public.products add column if not exists show_in_catalogue boolean default true;
-- Jewellery shops: product details (empty for other shop types)
alter table public.products add column if not exists metal text;
alter table public.products add column if not exists purity text;
alter table public.products add column if not exists gross_weight_g numeric(10,3);
alter table public.products add column if not exists net_weight_g numeric(10,3);
alter table public.products add column if not exists stone_details text;
alter table public.products add column if not exists making_charges text;
alter table public.products add column if not exists huid text;
-- Optional sale window: the sale price applies only between these dates.
-- Checkout reads these columns, so they must exist (they were missing
-- from every older setup step; SKSS had them added by hand).
alter table public.products add column if not exists sale_start_date timestamptz;
alter table public.products add column if not exists sale_end_date   timestamptz;
create index if not exists products_metal_idx on public.products(metal);

-- Product images
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  url text not null, public_id text, alt_text text,
  is_primary boolean default false, order_index int default 0
);

-- Product variants (colours + stock)
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  colour text not null, colour_hex text default '#8B1A2B',
  stock int default 0, sku text, image_url text
);

-- Carts
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  product_id uuid, product_name text, product_slug text, product_image text,
  colour text, colour_hex text, original_price numeric, sale_price numeric,
  quantity int default 1, stock int default 0, gst_rate numeric default 5,
  created_at timestamptz default now(),
  unique(user_id, product_id, colour)
);
-- Abandoned-cart reminders look at when a cart last changed
alter table public.carts add column if not exists updated_at timestamptz default now();

-- Addresses
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  full_name text, phone text, address_line1 text, address_line2 text,
  city text, state text, pincode text, is_default boolean default false,
  created_at timestamptz default now()
);

-- Wishlists
create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  created_at timestamptz default now(),
  unique(user_id, product_id)
);

-- Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique,
  user_id uuid references public.profiles(id),
  status text default 'confirmed',
  payment_status text default 'pending',
  payment_method text, razorpay_order_id text, razorpay_payment_id text,
  coupon_code text, coupon_discount numeric default 0,
  subtotal numeric, shipping_charge numeric default 0,
  total_gst numeric default 0, total_amount numeric,
  address_snapshot jsonb,
  shiprocket_order_id text, tracking_id text, courier_name text,
  estimated_delivery text, return_reason text, return_image_url text,
  notes text, whatsapp_sent boolean default false,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
-- One order per online payment: stops the same payment creating two orders
-- (e.g. a double click). Skipped with a notice if old duplicates exist.
do $$
begin
  create unique index if not exists orders_razorpay_payment_id_key
    on public.orders(razorpay_payment_id) where razorpay_payment_id is not null;
exception when others then
  raise notice 'orders_razorpay_payment_id_key not created: %', sqlerrm;
end $$;

-- Order items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  product_id uuid, product_name text, product_image text,
  colour text, quantity int, original_price numeric, sale_price numeric,
  gst_rate numeric, gst_amount numeric, total numeric
);
-- Admin "reset test data" deletes order items by date
alter table public.order_items add column if not exists created_at timestamptz default now();

-- Checkout details kept while the customer pays, so the order can still be
-- saved from Razorpay's message if the page is closed right after paying.
-- Only the server reads it (row level security on, no rules).
create table if not exists public.pending_checkouts (
  razorpay_order_id text primary key,
  user_id uuid not null,
  details jsonb not null,
  created_at timestamptz default now()
);
create index if not exists pending_checkouts_created_idx on public.pending_checkouts(created_at);

-- Coupons
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null, type text not null,
  value numeric default 0, min_order_value numeric default 0,
  max_usage_count int default 100, usage_count int default 0,
  per_user_limit int default 1, expiry_date timestamptz,
  is_active boolean default true, created_at timestamptz default now()
);

-- Reviews
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  user_id uuid references public.profiles(id),
  rating int check (rating between 1 and 5),
  comment text, is_approved boolean default false,
  is_verified_purchase boolean default false,
  created_at timestamptz default now(),
  unique(product_id, user_id)
);

-- Banners
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  display_order int default 0, is_active boolean default true,
  overlay_style text default 'dark', text_color text default 'white',
  image_url text, image_focus text default 'center',
  video_url text, video_urls text, slides jsonb,
  heading text, heading_italic text, subheading text,
  badge_text text, cta_label text default 'Shop Now',
  cta_url text default '/shop', cta_secondary_label text, cta_secondary_url text,
  created_at timestamptz default now()
);

-- Site config (all admin settings live here)
create table if not exists public.site_config (
  key text primary key, value text,
  updated_at timestamptz default now()
);

-- Admin notifications
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  type text, title text, message text,
  is_read boolean default false, created_at timestamptz default now()
);
-- Order cancel / return notifications link back to the order
alter table public.admin_notifications add column if not exists reference_type text;
alter table public.admin_notifications add column if not exists reference_id   text;

-- Contact messages
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null, email text not null, message text not null,
  is_read boolean default false, created_at timestamptz default now()
);
-- Contact form has an optional phone number
alter table public.contact_messages add column if not exists phone text;

-- Newsletter subscribers
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text unique not null, subscribed_at timestamptz default now()
);

-- Restock requests ("tell me when it is back")
create table if not exists public.restock_requests (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  colour text, email text, user_id uuid,
  created_at timestamptz default now(),
  unique(product_id, colour, email)
);

-- Audit logs (who did what, from where)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  action text, table_name text, record_id text,
  user_id uuid, details jsonb, created_at timestamptz default now()
);
alter table public.audit_logs add column if not exists admin_id    uuid;
alter table public.audit_logs add column if not exists admin_email text;
alter table public.audit_logs add column if not exists admin_name  text;
alter table public.audit_logs add column if not exists admin_role  text;
alter table public.audit_logs add column if not exists entity_type text;
alter table public.audit_logs add column if not exists entity_id   text;
alter table public.audit_logs add column if not exists ip_address  text;

-- Optional page: Our Weavers (switch on in admin → Config)
create table if not exists public.weavers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  region text, craft text, story text, image_url text,
  years_crafting int,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Optional page: Fabric Guide (also used by the fabric pop-up on product pages)
create table if not exists public.fabric_guides (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  tagline text, description text, care_instructions text,
  occasions text[] default '{}',
  price_range text,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Optional page: Lookbook
create table if not exists public.lookbook_photos (
  id uuid primary key default gen_random_uuid(),
  title text, description text,
  image_url text not null,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Occasions (the swipe catalogue's "what are you shopping for?" screen)
create table if not exists public.occasions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  image_url text,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Flash sales (one active at a time, with a countdown on the store)
create table if not exists public.flash_sales (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean default false,
  banner_image text,
  created_at timestamptz default now()
);

create table if not exists public.flash_sale_products (
  id uuid primary key default gen_random_uuid(),
  flash_sale_id uuid not null references public.flash_sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  sale_name text, sale_description text, sale_image_url text,
  original_price numeric,
  sale_price numeric not null,
  stock_quantity int default 0,
  is_standalone boolean default false,
  created_at timestamptz default now()
);
create index if not exists flash_sale_products_sale_idx on public.flash_sale_products(flash_sale_id);

-- Swipe catalogue visitors (name, phone and shortlist) — admin → Catalogue Leads
create table if not exists public.catalogue_sessions (
  id uuid primary key default gen_random_uuid(),
  name text, phone text,
  wishlist jsonb default '[]'::jsonb,
  occasion jsonb,
  device_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists catalogue_sessions_created_idx on public.catalogue_sessions(created_at desc);

-- ── 4. Keep updated_at current ─────────────────────────────────────
drop trigger if exists carts_set_updated_at on public.carts;
create trigger carts_set_updated_at before update on public.carts
  for each row execute function public.set_updated_at();
drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
drop trigger if exists catalogue_sessions_set_updated_at on public.catalogue_sessions;
create trigger catalogue_sessions_set_updated_at before update on public.catalogue_sessions
  for each row execute function public.set_updated_at();

-- ── 5. Functions the website calls ─────────────────────────────────

-- New login → customer profile.
-- Runs as the login service, so table names are written in full.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), 'customer');
  return new;
end;
$$;
-- Created only if missing (dropping a trigger on auth.users needs more
-- rights than the SQL editor has on some Supabase projects).
do $$
begin
  if not exists (select 1 from pg_trigger
                 where tgname = 'on_auth_user_created'
                   and tgrelid = 'auth.users'::regclass) then
    create trigger on_auth_user_created after insert on auth.users
      for each row execute function public.handle_new_user();
  end if;
end $$;

-- Atomic order placement (checks stock + creates order in one transaction)
create or replace function public.place_order_atomic(
  p_user_id uuid, p_order_number text, p_status text, p_payment_status text,
  p_payment_method text, p_razorpay_order_id text, p_razorpay_payment_id text,
  p_subtotal numeric, p_shipping_charge numeric, p_total_gst numeric, p_total_amount numeric,
  p_coupon_code text, p_coupon_discount numeric, p_address_snapshot jsonb, p_items jsonb
) returns uuid language plpgsql as $$
declare
  v_order_id uuid; v_item jsonb; v_stock int;
begin
  -- Check stock for all items first
  for v_item in select * from jsonb_array_elements(p_items) loop
    select stock into v_stock from product_variants
      where product_id = (v_item->>'product_id')::uuid and colour = v_item->>'colour';
    if v_stock is null or v_stock < (v_item->>'quantity')::int then
      raise exception 'Out of stock: % (%)', v_item->>'product_name', v_item->>'colour';
    end if;
  end loop;
  -- Create order
  insert into orders (user_id, order_number, status, payment_status, payment_method,
    razorpay_order_id, razorpay_payment_id, subtotal, shipping_charge, total_gst, total_amount,
    coupon_code, coupon_discount, address_snapshot, created_at, updated_at)
  values (p_user_id, p_order_number, p_status, p_payment_status, p_payment_method,
    p_razorpay_order_id, p_razorpay_payment_id, p_subtotal, p_shipping_charge, p_total_gst, p_total_amount,
    p_coupon_code, p_coupon_discount, p_address_snapshot, now(), now())
  returning id into v_order_id;
  -- Insert order items and deduct stock
  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into order_items (order_id, product_id, product_name, product_image, colour, quantity,
      original_price, sale_price, gst_rate, gst_amount, total)
    values (v_order_id, (v_item->>'product_id')::uuid, v_item->>'product_name', v_item->>'product_image',
      v_item->>'colour', (v_item->>'quantity')::int, (v_item->>'original_price')::numeric,
      (v_item->>'sale_price')::numeric, (v_item->>'gst_rate')::numeric,
      (v_item->>'gst_amount')::numeric, (v_item->>'total')::numeric);
    update product_variants set stock = stock - (v_item->>'quantity')::int
      where product_id = (v_item->>'product_id')::uuid and colour = v_item->>'colour';
  end loop;
  return v_order_id;
end;
$$;

-- Deduct stock
create or replace function public.deduct_stock(p_product_id uuid, p_colour text, p_quantity int)
returns void language plpgsql as $$
begin
  update product_variants set stock = greatest(0, stock - p_quantity)
    where product_id = p_product_id and colour = p_colour;
end;
$$;

-- Restore stock (order cancellation and return approval)
create or replace function public.restore_stock(p_product_id uuid, p_colour text, p_quantity int)
returns void language plpgsql as $$
begin
  update product_variants set stock = stock + p_quantity
    where product_id = p_product_id and colour = p_colour;
end;
$$;

-- Increment coupon usage count
create or replace function public.increment_coupon_usage(coupon_code text)
returns void language plpgsql as $$
begin
  update coupons set usage_count = usage_count + 1 where code = coupon_code;
end;
$$;

-- Total revenue (admin dashboard)
create or replace function public.get_total_revenue()
returns table(sum numeric) language sql as $$
  select coalesce(sum(total_amount), 0) as sum
  from orders where payment_status = 'paid' and status != 'cancelled';
$$;

-- Set default address
create or replace function public.set_default_address(p_address_id uuid, p_user_id uuid)
returns void language plpgsql as $$
begin
  update addresses set is_default = false where user_id = p_user_id;
  update addresses set is_default = true where id = p_address_id and user_id = p_user_id;
end;
$$;

-- ── 6. Who is staff ────────────────────────────────────────────────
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

-- Customers can never give themselves a staff role or unblock themselves.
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

-- ── 7. Access rules (row level security) ───────────────────────────
-- The server (service role) skips these rules; they control what the
-- public, logged-in customers and staff can do from the browser.

-- 7a. Row level security on for every table (closed unless a rule allows)
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'categories', 'products', 'product_images', 'product_variants',
    'carts', 'addresses', 'wishlists', 'orders', 'order_items', 'pending_checkouts',
    'coupons', 'reviews', 'banners', 'site_config', 'admin_notifications',
    'contact_messages', 'newsletter_subscribers', 'restock_requests',
    'audit_logs', 'occasions', 'fabric_guides', 'lookbook_photos',
    'flash_sales', 'flash_sale_products', 'weavers', 'catalogue_sessions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- 7b. Remove old rules that were open to everyone (databases set up
--     from the old SETUP.md had "Service role ..." rules with no role).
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

-- 7c. Customers: their own profile, cart, addresses, wishlist, orders, reviews
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles for select using (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "Users manage own cart" on public.carts;
create policy "Users manage own cart" on public.carts for all using (auth.uid() = user_id);
drop policy if exists "Users manage own addresses" on public.addresses;
create policy "Users manage own addresses" on public.addresses for all using (auth.uid() = user_id);
drop policy if exists "Users manage own wishlist" on public.wishlists;
create policy "Users manage own wishlist" on public.wishlists for all using (auth.uid() = user_id);

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders for select using (auth.uid() = user_id);
drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items for select
  using (exists (select 1 from public.orders where orders.id = order_id and orders.user_id = auth.uid()));

drop policy if exists "Users insert own review" on public.reviews;
create policy "Users insert own review" on public.reviews for insert with check (auth.uid() = user_id);

-- 7d. Public: shop content anyone may read
drop policy if exists "Public read" on public.categories;
create policy "Public read" on public.categories for select using (true);
drop policy if exists "Public read active" on public.products;
create policy "Public read active" on public.products for select using (is_active = true);
drop policy if exists "Public read" on public.product_images;
create policy "Public read" on public.product_images for select using (true);
drop policy if exists "Public read" on public.product_variants;
create policy "Public read" on public.product_variants for select using (true);
drop policy if exists "Public read active" on public.coupons;
create policy "Public read active" on public.coupons for select using (is_active = true);
drop policy if exists "Public read approved" on public.reviews;
create policy "Public read approved" on public.reviews for select using (is_approved = true);
drop policy if exists "Public read active" on public.banners;
create policy "Public read active" on public.banners for select using (is_active = true);

do $$
declare t text;
begin
  foreach t in array array['occasions', 'fabric_guides', 'lookbook_photos',
                           'flash_sales', 'flash_sale_products', 'weavers']
  loop
    execute format('drop policy if exists "Public read" on public.%I', t);
    execute format('create policy "Public read" on public.%I for select using (true)', t);
  end loop;
end $$;

-- Settings: the public may read only non-secret settings (brand name,
-- shipping charges, support email, ...). Anything that looks like a key,
-- secret, password or token, and every setup_* setting, is hidden.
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

-- 7e. Public: forms anyone may submit (but not read back)
drop policy if exists "Anyone can submit" on public.contact_messages;
create policy "Anyone can submit" on public.contact_messages for insert with check (true);
drop policy if exists "Anyone can subscribe" on public.newsletter_subscribers;
create policy "Anyone can subscribe" on public.newsletter_subscribers for insert with check (true);
drop policy if exists "Anyone can request" on public.restock_requests;
create policy "Anyone can request" on public.restock_requests for insert with check (true);
drop policy if exists "Anyone can start a session" on public.catalogue_sessions;
create policy "Anyone can start a session" on public.catalogue_sessions for insert with check (true);

-- 7f. Admin panel: logged-in, unblocked staff may do everything
--     (pending_checkouts and bazaarly_schema_versions stay server-only)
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
    execute format('drop policy if exists "Staff full access" on public.%I', t);
    execute format(
      'create policy "Staff full access" on public.%I for all to authenticated '
      'using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

-- ── 8. The database master key must never be stored in a table ─────
-- It belongs only in Vercel → Settings → Environment Variables.
delete from public.site_config where key = 'setup_supabase_service_role_key';

-- ── 9. Record this update ──────────────────────────────────────────
insert into public.bazaarly_schema_versions (version, name)
values ('0001', 'Baseline: complete store database')
on conflict (version) do nothing;

commit;

-- ┌──────────────────────────────────────────────────────────────────
-- │ 0002_coming_soon.sql
-- └──────────────────────────────────────────────────────────────────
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

-- Done. This shop's database updates:
select version, name, applied_at from public.bazaarly_schema_versions order by version;
