-- ⚠️ OLD FILE — REPLACED by supabase/install.sql (December 2026).
--    Everything below is already inside install.sql. Do not run this
--    file on a new shop; it is kept only for reference.
-- ════════════════════════════════════════════════════════════════════
-- Schema additions — tables and columns the app uses that Step 1a of
-- SETUP.md does not create.
--
-- When:  right after Step 1a (and 1b), BEFORE supabase/security-fix.sql.
-- How:   paste the whole file into Supabase → SQL Editor → Run.
-- Safe to run more than once, and safe on a database that already has
-- some of these tables (nothing is dropped, no data is changed).
--
-- Access rules for the new tables are added by security-fix.sql, so run
-- that file next. Until then these tables are closed to everyone except
-- the server.
-- ════════════════════════════════════════════════════════════════════

-- ── Shared helper: keep updated_at current on every change ─────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── Missing columns on existing tables ─────────────────────────────

-- Order cancel / return notifications link back to the order
alter table public.admin_notifications add column if not exists reference_type text;
alter table public.admin_notifications add column if not exists reference_id   text;

-- Admin audit trail (who did what, from where)
alter table public.audit_logs add column if not exists admin_id    uuid;
alter table public.audit_logs add column if not exists admin_email text;
alter table public.audit_logs add column if not exists admin_name  text;
alter table public.audit_logs add column if not exists admin_role  text;
alter table public.audit_logs add column if not exists entity_type text;
alter table public.audit_logs add column if not exists entity_id   text;
alter table public.audit_logs add column if not exists ip_address  text;

-- Abandoned-cart reminders look at when a cart last changed
alter table public.carts add column if not exists updated_at timestamptz default now();
drop trigger if exists carts_set_updated_at on public.carts;
create trigger carts_set_updated_at before update on public.carts
  for each row execute function public.set_updated_at();

-- Sitemap uses the last change date of each category
alter table public.categories add column if not exists updated_at timestamptz default now();
drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

-- Contact form has an optional phone number
alter table public.contact_messages add column if not exists phone text;

-- Admin "reset test data" deletes order items by date
alter table public.order_items add column if not exists created_at timestamptz default now();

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
create index if not exists products_metal_idx on public.products(metal);

-- ── Missing tables ─────────────────────────────────────────────────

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

-- Occasions (used by the swipe catalogue's "what are you shopping for?" screen)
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

-- Swipe catalogue visitors (name, phone and shortlist) — shown in admin → Catalogue Leads
create table if not exists public.catalogue_sessions (
  id uuid primary key default gen_random_uuid(),
  name text, phone text,
  wishlist jsonb default '[]'::jsonb,
  occasion jsonb,
  device_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
drop trigger if exists catalogue_sessions_set_updated_at on public.catalogue_sessions;
create trigger catalogue_sessions_set_updated_at before update on public.catalogue_sessions
  for each row execute function public.set_updated_at();
create index if not exists catalogue_sessions_created_idx on public.catalogue_sessions(created_at desc);

-- Row level security on: closed by default. security-fix.sql adds the rules.
alter table public.weavers             enable row level security;
alter table public.fabric_guides       enable row level security;
alter table public.lookbook_photos     enable row level security;
alter table public.occasions           enable row level security;
alter table public.flash_sales         enable row level security;
alter table public.flash_sale_products enable row level security;
alter table public.catalogue_sessions  enable row level security;

-- One order per online payment: stops the same payment creating two orders
-- (e.g. a double click). Skipped with a notice if old duplicates exist.
do $$
begin
  create unique index if not exists orders_razorpay_payment_id_key
    on public.orders(razorpay_payment_id) where razorpay_payment_id is not null;
exception when others then
  raise notice 'orders_razorpay_payment_id_key not created: %', sqlerrm;
end $$;

-- Checkout details kept while the customer pays, so the order can still be
-- saved from Razorpay's message if the page is closed right after paying.
-- Only the server reads it (row level security on, no rules = no public access).
create table if not exists public.pending_checkouts (
  razorpay_order_id text primary key,
  user_id uuid not null,
  details jsonb not null,
  created_at timestamptz default now()
);
create index if not exists pending_checkouts_created_idx on public.pending_checkouts(created_at);
alter table public.pending_checkouts enable row level security;

-- Done. Next: run supabase/security-fix.sql
