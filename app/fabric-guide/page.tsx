import { createClient } from '@/lib/supabase/server'
import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCfg } from '@/lib/get-config'
import { OPTIONAL_PAGES } from '@/lib/site'
import FabricGuideClient from './FabricGuideClient'

export const metadata: Metadata = {
  title: 'Fabric Guide — Know Your Silk',
  description: 'A complete guide to silk saree fabrics — Kanjivaram, Banarasi, Chanderi, Tussar and more. Learn care instructions, occasions, and pricing.',
}

export const revalidate = 60 // short, so switching the page on/off in admin shows quickly

export default async function FabricGuidePage() {
  // This page is optional per shop; hide it unless switched on in admin Config
  if ((await getCfg(OPTIONAL_PAGES.fabricGuide.key, '')).trim().toLowerCase() !== 'true') notFound()
  const supabase = createClient()
  const { data: fabrics } = await supabase
    .from('fabric_guides')
    .select('*')
    .eq('is_active', true)
    .order('display_order')

  return <FabricGuideClient fabrics={fabrics || []} />
}
