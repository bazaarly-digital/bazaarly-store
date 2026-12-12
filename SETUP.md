# Online Store — Complete Setup Guide

Full first-time setup guide for one shop's online store.
Each shop gets its **own** Supabase project and its **own** two Vercel projects:
`skss-storefront` (customer-facing) and `skss-admin` (admin panel).
Nothing in the code is tied to one shop — the shop's name, logo, colours and
optional pages are all set in Vercel and in the admin Config page.

---

## Overview — Setup Order

Follow these steps **in order**. Each step depends on the one before it.

```
1. Supabase  →  2. Cloudinary  →  3. Razorpay  →  4. Resend  →  5. Shiprocket
     ↓
6. Vercel (deploy both projects)
     ↓
7. Admin Config (fill in all keys)
     ↓
8. Test the full order flow
```

---

## Step 1 — Supabase

**Where to get keys:** https://supabase.com/dashboard → your project → Settings → API

| Key | Where used |
|-----|-----------|
| Project URL | Both repos |
| Anon/Public Key | Both repos |
| Service Role Key | Both repos (server-side only) |

### 1a — Create the database (one file)

Open [`supabase/install.sql`](supabase/install.sql), copy the **whole** file,
paste it into Supabase → SQL Editor and click **Run**.

It creates every table, function and access rule the store and admin panel
need, with the database locked down (visitors cannot read orders, customer
details or secret settings). The last result lists the database updates
now installed — you should see `0001 Baseline: complete store database`.

It is safe to run again, and safe on a shop that was set up from an older
copy of this guide: it adds only what is missing and keeps all data.
See [`supabase/README.md`](supabase/README.md) for how later updates work.

> The old steps (tables, functions, `schema-additions.sql`, `security-fix.sql`)
> are all inside `install.sql` now. Do not run them separately.

### 1b — Create superadmin account

1. Go to Supabase → Authentication → Users → Add User
2. Enter your email and a strong password
3. Run this SQL to give it superadmin role:

```sql
update profiles set role = 'superadmin' where email = 'your@email.com';
```

---

## Step 2 — Cloudinary

**Where:** https://cloudinary.com → free account (25GB storage)

**Keys to copy:**
- Cloud Name (on dashboard homepage)
- API Key
- API Secret

**Create two upload presets** (Settings → Upload → Add upload preset):

| Preset name | Signing mode | Folder |
|-------------|-------------|--------|
| `skss_products` | Unsigned | `skss/products` |
| `skss_banners` | Unsigned | `skss/banners` |

---

## Step 3 — Razorpay

**Where:** https://dashboard.razorpay.com → Settings → API Keys

Use **Test keys** (`rzp_test_...`) while testing, switch to Live keys before going live.

**Keys to copy:**
- Key ID (starts with `rzp_test_` or `rzp_live_`)
- Key Secret

**Webhook (so no paid order is lost if a customer closes the page after paying):**
1. Make up a long random password (e.g. from generate-secret.vercel.app/32) — this is the *webhook secret*
2. Razorpay Dashboard → **Settings → Webhooks → Add New Webhook**
3. Webhook URL: `https://YOUR-STORE-DOMAIN/api/payment-webhook`
4. Secret: the password from step 1
5. Active events: tick **payment.captured** and **order.paid**
6. Save, then put the same password in Admin → Config → Razorpay → **Webhook Secret**

Do this separately for Test mode and Live mode (Razorpay keeps them apart).

---

## Step 4 — Resend (Email)

**Where:** https://resend.com → free account

1. Add and verify your domain (e.g. `rnb.com`)
2. Create an API key (API Keys → Create API Key)
3. Note the From email address you'll send from (e.g. `orders@rnb.com`)

**Keys to copy:**
- API Key (starts with `re_`)
- From Email (`orders@yourdomain.com`)
- Admin Email (where you want new order alerts sent)

---

## Step 5 — Shiprocket

**Where:** https://app.shiprocket.in → Settings → Additional Settings → API Users

1. Click **+ Add New API User**
2. Use a dedicated email (e.g. `api@rnb.com`) — **not your main login**
3. Copy the password shown — **it is only shown once**

**Keys to copy:**
- API Email
- API Password

---

## Step 6 — Deploy to Vercel

Deploy **both** projects separately.

### 6a — Environment variables for skss-storefront

Go to Vercel → skss-storefront → Settings → Environment Variables. Add:

| Variable | Value | Where to find |
|----------|-------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGci...` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJhbGci...` | Supabase → Settings → API |
| `NEXT_PUBLIC_SITE_URL` | `https://yourshop.in` | The shop's domain (or its Vercel domain) |
| `NEXT_PUBLIC_BRAND_NAME` | `Shop Name` | The shop's name |
| `NEXT_PUBLIC_BRAND_SHORT_NAME` | `ABC` | Used as order number prefix |
| `NEXT_PUBLIC_SHOP_TYPE` | `textile` or `jewellery` | **Business type — Bazaarly sets this.** Must match the admin project |

> Everything else (Razorpay, Resend, Shiprocket) is stored in the Admin Config DB and does not need to be set in Vercel.

### 6b — Environment variables for skss-admin

| Variable | Value | Where to find |
|----------|-------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGci...` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJhbGci...` | Supabase → Settings → API |
| `NEXT_PUBLIC_SITE_URL` | `https://yourshop.in` | The storefront's address (used in links sent to customers) |
| `NEXT_PUBLIC_BRAND_NAME` | `Shop Name` | Shown on the admin login page before settings load |
| `NEXT_PUBLIC_SHOP_TYPE` | `textile` or `jewellery` | **Business type — Bazaarly sets this.** Same value as the storefront |

### 6c — Redeploy both projects

After adding env vars, click **Redeploy** on both projects.

---

## Step 7 — Admin Config (fill in all keys)

Go to `skss-admin.vercel.app` → login with your superadmin account → **Config** → **Setup & Integrations**.

Fill in **each section in order** and click **Test Connection** after each one:

### Supabase
| Field | Value |
|-------|-------|
| Supabase Project URL | `https://xxxx.supabase.co` |
| Supabase Anon Key | `eyJhbGci...` (public key) |

### Razorpay
| Field | Value |
|-------|-------|
| Razorpay Key ID | `rzp_test_xxxx` (test) or `rzp_live_xxxx` (live) |
| Razorpay Key Secret | From Razorpay dashboard |
| Razorpay Webhook Secret | The password you set on the Razorpay webhook (Step 3) |

Click **Test Connection** — should show ✓

### Resend
| Field | Value |
|-------|-------|
| Resend API Key | `re_xxxx` |
| From Email | `orders@yourdomain.com` |
| Admin Notification Email | `you@yourdomain.com` |

Click **Test Connection** — should show ✓

### Cloudinary
| Field | Value |
|-------|-------|
| Cloud Name | From Cloudinary dashboard |
| API Key | From Cloudinary dashboard |
| API Secret | From Cloudinary dashboard |

Click **Test Connection** — should show ✓

### Shiprocket
| Field | Value |
|-------|-------|
| Shiprocket API Email | The API user email you created |
| Shiprocket API Password | The password shown on creation |

Click **Test Connection** — should show ✓

### Site URLs
| Field | Value |
|-------|-------|
| Storefront URL | `https://skss-storefront.vercel.app` |
| Admin Panel URL | `https://skss-admin.vercel.app` |
| Internal API Secret | Any random 32-char string — generate at `generate-secret.vercel.app/32` |

Click **Save All Changes**.

---

## Step 8 — Brand & Store Settings

**Business type** is set by Bazaarly in Vercel (`NEXT_PUBLIC_SHOP_TYPE`, step 6) and the
shop owner cannot change it. It fills in all the store's wording — homepage text, search
hints, FAQs, Google titles and keywords, and emails.

In Admin Config → **Brand & Design** tab → **Shop Type & Wording**:
- The card shows the business type (read-only).
- Any line of wording can be changed there; leave a field empty to keep the default
  shown in grey.

In Admin Config → **Brand & Design** tab:
- Upload your logo
- Set brand colours (primary crimson, accent gold)
- Set heading and body fonts

In Admin Config → **Store Settings** tab:
- Free shipping threshold (e.g. ₹1999)
- Default shipping charge (e.g. ₹99)
- Estimated delivery days (e.g. `5-7`)
- Return window days (e.g. `7`)
- Default GST rate (e.g. `5`)
- Low stock alert threshold (e.g. `5`)
- Your GSTIN
- WhatsApp number (with country code, e.g. `+919876543210`)
- Support email
- Social media URLs

In Admin Config → **Brand & Design** → Brand Identity:
- **Brand Subtitle** — the small line under the shop name (e.g. `SILKS & SAREES`,
  `GOLD & DIAMONDS`). Leave it empty to hide it.

In Admin Config → **Store Settings** tab → **Optional Pages** — type `true` to show a page,
leave empty to hide it (hidden pages return "not found" and drop out of the footer):

| Setting | Page | Suits |
|---------|------|-------|
| `page_weavers_enabled` | Our Weavers | Saree / handloom shops |
| `page_fabric_guide_enabled` | Fabric Guide (and the "full guide" link on product pages) | Saree / textile shops |
| `page_lookbook_enabled` | Lookbook | Any shop with styled photos |

### Jewellery shops (`NEXT_PUBLIC_SHOP_TYPE=jewellery`)

What changes for a jewellery shop:
- **Products** have Metal, Purity, Gross weight, Net weight, Stone details, Making
  charges and HUID instead of fabric / weave / origin. These show in the product page's
  "Product Details" box.
- **Options are sizes** (bangle and ring sizes) shown as buttons, not colour swatches.
  A piece with no sizes is saved as "Single Piece" and shows no size picker. With several
  sizes the customer must pick one before adding to cart.
- **GST** for new products starts at 3% (can be changed per product). Leave
  "Default GST Rate" empty in Store Settings, or set it to `3` — the cart and checkout
  use it.
- **Shop filter** shows metals instead of fabrics. The list is in Config → Store
  Settings → **Metal Types** (default: Gold, Silver, Platinum, Rose Gold, White Gold).
- **Online limit:** Config → Store Settings → **Online orders up to (₹)**
  (`enquiry_above_amount`). Pieces priced above it show "Enquire on WhatsApp" and
  "Book a Store Visit" instead of Add to Cart, and a cart above it is ordered on
  WhatsApp instead of checkout. Leave empty for no limit. Needs the WhatsApp number set.
- The Weavers and Fabric Guide menu items are hidden in the admin.

---

## Bazaarly-only switches (hosting settings)

These live in Vercel → Settings → Environment Variables. The shop owner has no access.
After changing one, click **Redeploy** (takes about a minute).

| Project | Variable | Value | Effect |
|---------|----------|-------|--------|
| both | `NEXT_PUBLIC_SHOP_TYPE` | `textile` / `jewellery` | Business type |
| admin | `BAZAARLY_BILLING_NOTICE` | `due` | Shop owner sees a "payment due" notice in admin (staff and customers never see it) |
| admin | `BAZAARLY_BILLING_NOTICE` | `paused` | Shop owner sees "your store is paused" in admin |
| storefront | `STORE_PAUSED` | `true` | Every store page shows "temporarily unavailable"; new orders are refused. Admin keeps working |

To undo, delete the variable (or leave it empty) and redeploy.

---

## Step 9 — Shiprocket Pickup Pincode

Open `skss-storefront/app/api/shiprocket/route.ts` and update the pickup pincode to your warehouse/shop location:

```ts
// Change 500001 to your actual shop pincode
pickup_postcode=500001
```

Commit and push to redeploy.

---

## Step 10 — Test the Full Order Flow

1. **Add a product** — Admin → Products → New Product (add stock > 0)
2. **Place a COD order** — Go to storefront → add to cart → checkout → COD
3. **Verify stock reduced** — Admin → Stock → check the variant dropped
4. **Mark as Shipped** — Admin → Orders → open order → change status → add tracking number
5. **Test online payment** — Use Razorpay test card `4111 1111 1111 1111`, any future expiry, any CVV
6. **Test cancellation** — Place another order → cancel from storefront → verify stock restored
7. **Test return** — Mark a delivered order as return requested → Admin → Returns → Approve → verify stock restored

---

## Quick Reference — Where Each Key Comes From

| Key | Source URL | Notes |
|-----|-----------|-------|
| Supabase URL + Keys | supabase.com/dashboard → Settings → API | All 3 keys required |
| Cloudinary Cloud Name | console.cloudinary.com | On dashboard homepage |
| Cloudinary API Key + Secret | console.cloudinary.com → Settings → API Keys | Create upload presets too |
| Razorpay Key ID + Secret | dashboard.razorpay.com → Settings → API Keys | Use test keys first |
| Razorpay Webhook Secret | You make it up; same value in Razorpay → Settings → Webhooks | URL: /api/payment-webhook |
| Resend API Key | resend.com → API Keys | Verify your domain first |
| Shiprocket Email + Password | app.shiprocket.in → Settings → API Users | Use dedicated API user |
| Internal API Secret | Generate yourself | Use generate-secret.vercel.app/32 |
| Vercel domains | vercel.com → your project | After first deploy |

---

## Troubleshooting

**Test Connection fails for any integration**  
→ The button calls a server-side route — if you see a network error, check that the admin panel is fully deployed and the Supabase keys are set in Vercel.

**Orders not appearing in admin**  
→ Check `SUPABASE_SERVICE_ROLE_KEY` is set correctly in Vercel for the storefront.

**Stock not restoring on cancellation**  
→ Make sure `setup_site_url` and `setup_internal_api_secret` are both filled in Admin Config → Site URLs. They must match between admin and storefront.

**Emails not sending**  
→ Verify your domain in Resend. The From email must be from a verified domain.

**Shiprocket pincode check always shows "delivery available"**  
→ Your Shiprocket credentials may be wrong. Test them in Admin Config → Test Connection. Also update the pickup pincode in `app/api/shiprocket/route.ts`.

**Payment showing as pending for COD orders**  
→ This is correct — COD orders start as `payment_status: pending` and only change to `paid` after delivery.
