import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import ContactClient from './ContactClient'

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
    title: 'Contact Us',
    description: `Get in touch with us for any queries about our ${t.collection}, orders or returns. We are here to help.`,
    alternates: { canonical: `${SITE_URL}/contact` },
    openGraph: {
      title: `Contact Us | ${brandName}`,
      description: `Get in touch with us for any queries about our ${t.collection}, orders or returns. We are here to help.`,
      type: 'website',
      url: `${SITE_URL}/contact`,
    },
  }
}

export default async function ContactPage() {
  const shopText = await loadShopText()
  const supabase = createClient()
  const { data } = await supabase.from('site_config').select('key, value')
    .in('key', ['brand_name', 'whatsapp_number', 'support_email', 'business_address', 'contact_hours', 'contact_map_url'])
  const cfg: Record<string, string> = {}
  data?.forEach((r: any) => { cfg[r.key] = r.value })
  // Local Business Schema
  const localBusinessSchema = {
    '@context': 'https://schema.org',
    '@type': shopText.schemaType,
    name: cfg.brand_name || DEFAULT_BRAND_NAME,
    description: shopText.seoSummary,
    url: SITE_URL,
    telephone: cfg.whatsapp_number || '',
    email: cfg.support_email || '',
    address: cfg.business_address ? {
      '@type': 'PostalAddress',
      streetAddress: cfg.business_address,
      addressCountry: 'IN',
    } : undefined,
    openingHours: cfg.contact_hours || 'Mo-Sa 10:00-19:00',
    priceRange: '₹₹₹',
    currenciesAccepted: 'INR',
    paymentAccepted: 'Cash, Credit Card, UPI, Net Banking',
    areaServed: 'India',
  }

  return (
    <>
      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }} />
      <ContactClient cfg={cfg} />
    </>
  )
}
