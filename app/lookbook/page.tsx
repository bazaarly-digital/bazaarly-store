import { createClient } from '@/lib/supabase/server'
import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCfg } from '@/lib/get-config'
import { OPTIONAL_PAGES } from '@/lib/site'
import LookbookClient from './LookbookClient'

export const metadata: Metadata = {
  title: 'Lookbook — Styled Sarees in Real Life',
  description: 'Browse our lookbook — styled sarees worn for weddings, festive occasions and everyday elegance.',
}

export const revalidate = 60 // short, so switching the page on/off in admin shows quickly

export default async function LookbookPage() {
  // This page is optional per shop; hide it unless switched on in admin Config
  if ((await getCfg(OPTIONAL_PAGES.lookbook.key, '')).trim().toLowerCase() !== 'true') notFound()
  const supabase = createClient()
  const { data: photos } = await supabase
    .from('lookbook_photos').select('*').eq('is_active', true).order('display_order')
  return <LookbookClient photos={photos || []} />
}
