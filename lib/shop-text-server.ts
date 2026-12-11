import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getShopText, SHOP_TEXT_KEYS, type ShopText } from '@/lib/shop-text'

// Loads the shop type and any wording changes for pages rendered on the server.
// (API routes use getShopText(await getCfgMap()) instead.)
export const loadShopText = cache(async (): Promise<ShopText> => {
  try {
    const supabase = createClient()
    const { data } = await supabase.from('site_config').select('key, value').in('key', SHOP_TEXT_KEYS)
    const cfg: Record<string, string> = {}
    data?.forEach((r: any) => { if (r.value != null) cfg[r.key] = r.value })
    return getShopText(cfg)
  } catch {
    return getShopText(null)
  }
})
