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
