import { createClient } from '@/lib/supabase/server'
import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCfg } from '@/lib/get-config'
import { OPTIONAL_PAGES } from '@/lib/site'
import WeaversClient from './WeaversClient'

export const metadata: Metadata = {
  title: 'Our Weavers — The Artisans Behind Every Saree',
  description: 'Meet the master weavers and artisans who craft every saree with generations of skill and tradition.',
}

export const revalidate = 60 // short, so switching the page on/off in admin shows quickly

export default async function WeaversPage() {
  // This page is optional per shop; hide it unless switched on in admin Config
  if ((await getCfg(OPTIONAL_PAGES.weavers.key, '')).trim().toLowerCase() !== 'true') notFound()
  const supabase = createClient()
  const { data: weavers } = await supabase
    .from('weavers').select('*').eq('is_active', true).order('display_order')
  return <WeaversClient weavers={weavers || []} />
}
