import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import AboutClient from './AboutClient'

import { SITE_URL } from '@/lib/site'
import { loadShopText } from '@/lib/shop-text-server'
import { DEFAULT_BRAND_NAME } from '@/lib/site'

export async function generateMetadata(): Promise<Metadata> {
  const supabase = createClient()
  const { data } = await supabase.from('site_config').select('key, value')
    .in('key', ['brand_name'])
  const cfg: Record<string, string> = {}
  data?.forEach((r: any) => { cfg[r.key] = r.value })
  const brandName = cfg.brand_name || DEFAULT_BRAND_NAME
  const t = await loadShopText()

  return {
    title: 'About Us',
    description: `About ${brandName}. ${t.storeBlurb}`,
    alternates: { canonical: `${SITE_URL}/about` },
    openGraph: {
      title: `About Us | ${brandName}`,
      description: `About ${brandName}. ${t.storeBlurb}`,
      type: 'website',
      url: `${SITE_URL}/about`,
    },
  }
}

export default async function AboutPage() {
  const supabase = createClient()
  const { data } = await supabase.from('site_config').select('key, value')
    .in('key', ['about_content', 'about_title', 'brand_name', 'logo_url'])
  const cfg: Record<string, string> = {}
  data?.forEach((r: any) => { cfg[r.key] = r.value })
  return <AboutClient cfg={cfg} />
}
