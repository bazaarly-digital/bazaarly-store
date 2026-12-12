// Shared defaults for every shop that uses this storefront.
// Each shop sets its own values in Vercel (environment variables) and in the
// admin Config page; these are only used when nothing has been set.

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
).replace(/\/$/, '')

export const DEFAULT_BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME || 'Our Store'
export const DEFAULT_BRAND_SHORT_NAME = process.env.NEXT_PUBLIC_BRAND_SHORT_NAME || 'STORE'

// Optional pages. They suit some shops (a saree shop has weavers and fabrics)
// but not others (a jewellery shop), so each shop switches them on in
// admin → Config → Store Settings → Optional Pages. Off unless set to "true".
export const OPTIONAL_PAGES = {
  weavers:     { key: 'page_weavers_enabled',      href: '/weavers',      label: 'Our Weavers' },
  fabricGuide: { key: 'page_fabric_guide_enabled', href: '/fabric-guide', label: 'Fabric Guide' },
  lookbook:    { key: 'page_lookbook_enabled',     href: '/lookbook',     label: 'Lookbook' },
} as const

export function isPageOn(cfg: Record<string, string | undefined> | null | undefined, key: string): boolean {
  return String(cfg?.[key] ?? '').trim().toLowerCase() === 'true'
}

// Pause switch — Bazaarly only (hosting setting STORE_PAUSED=true in Vercel).
// Used when a shop's payment to Bazaarly is 15+ days overdue. Customers see a
// "temporarily unavailable" page; the admin panel keeps working so existing
// orders can still be completed.
export function isStorePaused(): boolean {
  return ['true', '1', 'yes'].includes(String(process.env.STORE_PAUSED || '').trim().toLowerCase())
}

// While paused, these API routes refuse to start NEW orders or reminder emails.
// Everything else (payment checks, shipping, order emails) keeps running.
export const PAUSE_BLOCKED_API = ['/api/razorpay', '/api/create-order', '/api/place-order', '/api/cron/']

// Coming soon (new shop, not opened yet): visitors see /coming-soon, except on
// these pages, which the shop owner needs to log in and preview the store.
// The same API routes as above refuse new orders from anyone but staff.
export const COMING_SOON_OPEN_PATHS = [
  '/coming-soon', '/login', '/forgot-password', '/reset-password', '/auth',
  '/robots.txt', '/manifest.webmanifest',
]
export const PREVIEW_COOKIE = 'store_preview'

/**
 * WhatsApp chat link with a message filled in. Empty when the shop has not
 * set its WhatsApp number (or still has the sample number).
 */
export function whatsappLink(number: string | undefined | null, text: string): string {
  let digits = String(number || '').replace(/\D/g, '')
  if (!digits || digits === '919999999999') return ''
  if (digits.length === 10) digits = `91${digits}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}
