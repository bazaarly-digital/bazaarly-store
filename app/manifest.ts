import { MetadataRoute } from 'next'
import { getCfgMap } from '@/lib/get-config'
import { getShopText } from '@/lib/shop-text'

// Set NEXT_PUBLIC_BRAND_NAME / NEXT_PUBLIC_BRAND_SHORT_NAME in Vercel for each shop.
import { DEFAULT_BRAND_NAME as BRAND_NAME, DEFAULT_BRAND_SHORT_NAME as SHORT_NAME } from '@/lib/site'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = getShopText(await getCfgMap())
  return {
    name: `${BRAND_NAME}`,
    short_name: SHORT_NAME,
    description: t.seoSummary,
    start_url: '/',
    display: 'standalone',
    background_color: '#FDFAF7',
    theme_color: '#8B1A2B',
    orientation: 'portrait',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    categories: ['shopping', t.shopType === 'jewellery' ? 'lifestyle' : 'fashion'],
    lang: 'en-IN',
  }
}
