import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'

import { SITE_URL } from '@/lib/site'

export async function generateMetadata(): Promise<Metadata> {
  const supabase = createClient()
  const { data } = await supabase.from('site_config').select('key, value')
    .in('key', ['brand_name'])
  const cfg: Record<string, string> = {}
  data?.forEach((r: any) => { cfg[r.key] = r.value })
  const brandName = cfg.brand_name || process.env.NEXT_PUBLIC_BRAND_NAME || 'Our Store'

  return {
    title: 'Return & Refund Policy',
    description: `Learn about our hassle-free return and refund policy. Easy returns within 7 days for eligible items.`,
    alternates: { canonical: `${SITE_URL}/policy` },
    openGraph: {
      title: `Return & Refund Policy | ${brandName}`,
      description: `Learn about our hassle-free return and refund policy. Easy returns within 7 days for eligible items.`,
      type: 'website',
      url: `${SITE_URL}/policy`,
    },
  }
}

export default async function Page() {
  const supabase = createClient()
  const { data } = await supabase.from('site_config').select('key, value')
    .in('key', ['policy_content', 'policy_title', 'brand_name'])
  const cfg: Record<string, string> = {}
  data?.forEach((r: any) => { cfg[r.key] = r.value })

  const title = cfg['policy_title'] || 'Return & Refund Policy'
  const content = cfg['policy_content'] || ''

  return (
    <div className="page-container py-16 max-w-4xl">
      <div className="mb-8">
        <p className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--gold)' }}>Return & Refund Policy</p>
        <h1 className="text-4xl font-light" style={{ fontFamily: 'var(--font-heading)' }}>{title}</h1>
        <div className="w-full h-px mt-6" style={{ background: 'linear-gradient(to right, var(--gold), transparent)' }} />
      </div>
      {content ? (
        <div className="prose-custom" dangerouslySetInnerHTML={{ __html: content }} />
      ) : (
        <div className="text-center py-16" style={{ color: 'var(--text-secondary)' }}>
          <p className="text-lg font-light mb-2" style={{ fontFamily: 'var(--font-heading)' }}>Content coming soon</p>
          <p className="text-sm">Update this page from Admin → Pages</p>
        </div>
      )}
    </div>
  )
}
