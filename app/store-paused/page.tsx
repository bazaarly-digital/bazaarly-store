import type { Metadata } from 'next'
import { getSiteConfig } from '@/lib/supabase/config'
import { DEFAULT_BRAND_NAME } from '@/lib/site'

// Shown on every page while Bazaarly has paused the store (STORE_PAUSED=true).
// It never says why — customers only see that the store is unavailable for now.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Temporarily unavailable', robots: { index: false, follow: false } }

export default async function StorePausedPage() {
  const cfg: any = await getSiteConfig().catch(() => ({}))
  const name = cfg.brand_name || DEFAULT_BRAND_NAME
  const wa = cfg.whatsapp_number && cfg.whatsapp_number !== '+919999999999' ? String(cfg.whatsapp_number).replace(/\D/g, '') : ''
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center" style={{ background: 'var(--ivory)' }}>
      {cfg.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cfg.logo_url} alt={name} width={80} height={80} style={{ objectFit: 'contain', marginBottom: 24 }} />
      )}
      <h1 className="font-light mb-3" style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(2rem, 6vw, 3rem)', color: 'var(--crimson)' }}>
        {name}
      </h1>
      <p className="text-sm max-w-sm mb-8" style={{ color: 'var(--text-secondary)', lineHeight: 1.8 }}>
        Our online store is temporarily unavailable. We will be back soon.
        {wa ? ' For orders and enquiries, please message us on WhatsApp.' : ''}
        {cfg.business_address ? ` You are also welcome to visit our store: ${cfg.business_address}.` : ''}
      </p>
      {wa && (
        <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex items-center gap-2">
          Message us on WhatsApp
        </a>
      )}
    </div>
  )
}
