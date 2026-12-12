import type { Metadata } from 'next'
import Link from 'next/link'
import { getSiteConfig } from '@/lib/supabase/config'
import { DEFAULT_BRAND_NAME, whatsappLink } from '@/lib/site'

// Shown on every page of a new shop until the owner clicks "Open my store"
// (admin → Setup). The shop's staff are let through by the middleware so
// they can preview the store; everyone else sees this page.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Opening soon', robots: { index: false, follow: false } }

export default async function ComingSoonPage() {
  const cfg: any = await getSiteConfig().catch(() => ({}))
  const name = cfg.brand_name || DEFAULT_BRAND_NAME
  const wa = whatsappLink(cfg.whatsapp_number, `Hello ${name}, I have a question.`)
  const email = cfg.support_email && cfg.support_email !== 'support@skss.in' ? cfg.support_email : ''
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center" style={{ background: 'var(--ivory)' }}>
      {cfg.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cfg.logo_url} alt={name} width={88} height={88} style={{ objectFit: 'contain', marginBottom: 24 }} />
      )}
      <p className="text-xs tracking-widest uppercase mb-3" style={{ color: 'var(--gold)' }}>Opening soon</p>
      <h1 className="font-light mb-3" style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(2rem, 6vw, 3rem)', color: 'var(--crimson)' }}>
        {name}
      </h1>
      {cfg.brand_tagline && (
        <p className="text-base mb-4" style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-heading)' }}>{cfg.brand_tagline}</p>
      )}
      <p className="text-sm max-w-sm mb-8" style={{ color: 'var(--text-secondary)', lineHeight: 1.8 }}>
        Our online store is getting ready and will open very soon.
        {cfg.business_address ? ` Meanwhile, you are welcome to visit us at ${cfg.business_address}.` : ''}
      </p>
      <div className="flex flex-wrap gap-3 justify-center">
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex items-center gap-2">
            Message us on WhatsApp
          </a>
        )}
        {email && (
          <a href={`mailto:${email}`} className="btn-outline inline-flex items-center gap-2">{email}</a>
        )}
      </div>
      <Link href="/login?redirect=/" className="text-xs mt-12 underline" style={{ color: 'var(--text-secondary)', opacity: 0.7 }}>
        Shop owner or staff? Log in to preview the store
      </Link>
    </div>
  )
}
