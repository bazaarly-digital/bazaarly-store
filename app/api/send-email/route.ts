import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { getCfg } from '@/lib/get-config'
import { sendStoreEmail } from '@/lib/email'

/**
 * Sends a store email for the admin panel (order status, shipping, back in stock).
 * Closed to the public: the caller must send the store's internal secret
 * (Admin → Config → Internal API Secret), which only the admin panel's server has.
 * Customer-facing emails are sent by the store's own server code instead
 * (order confirmation: api/place-order and api/payment-webhook; contact form: api/contact).
 */
export async function POST(request: Request) {
  const given = request.headers.get('x-internal-secret') || ''
  const expected = await getCfg('setup_internal_api_secret', process.env.INTERNAL_API_SECRET)
  const a = Buffer.from(given), b = Buffer.from(expected || '')
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }
  const r = await sendStoreEmail(body)
  return r.ok ? NextResponse.json({ success: true }) : NextResponse.json({ error: r.error }, { status: r.status })
}
