import { NextRequest, NextResponse } from 'next/server'
import { getCfg, getCfgMap } from '@/lib/get-config'
import { pickupPincode } from '@/lib/pickup'

// Module-level token cache — avoids re-authenticating on every pincode request
let srToken = ''
let srTokenExpiry = 0

async function getShiprocketToken(email: string, password: string): Promise<string> {
  if (srToken && Date.now() < srTokenExpiry) return srToken
  const res = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  const data = await res.json()
  if (data.token) {
    srToken = data.token
    srTokenExpiry = Date.now() + 23 * 60 * 60 * 1000 // cache 23h (token valid 24h)
  }
  return data.token || ''
}

const PIN = /^[1-9]\d{5}$/

export async function GET(req: NextRequest) {
  const pincode = (req.nextUrl.searchParams.get('pincode') || '').trim()
  if (!PIN.test(pincode)) return NextResponse.json({ available: false, message: 'Please enter a valid 6-digit PIN code' })
  const email    = await getCfg('shiprocket_email',          process.env.SHIPROCKET_EMAIL)
  const password = await getCfg('setup_shiprocket_password', process.env.SHIPROCKET_PASSWORD)
  const pickup   = pickupPincode(await getCfgMap(), process.env.SHIPROCKET_PICKUP_PINCODE)
  // Without Shiprocket, or without a pickup PIN code, give the general estimate (never another shop's PIN code)
  if (!email || !password || !pickup) {
    const eta = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    return NextResponse.json({ available: true, message: `Estimated delivery by ${eta}` })
  }
  try {
    const token = await getShiprocketToken(email, password)
    if (!token) throw new Error('Auth failed')
    const checkRes = await fetch(
      `https://apiv2.shiprocket.in/v1/external/courier/serviceability/?pickup_postcode=${pickup}&delivery_postcode=${pincode}&cod=1&weight=0.5`,
      { headers: { Authorization: `Bearer ${token}` } }
    )
    const data = await checkRes.json()
    const available = data.status === 200 && (data.data?.available_courier_companies?.length || 0) > 0
    const eta = data.data?.available_courier_companies?.[0]?.estimated_delivery_days || 7
    return NextResponse.json({ available, message: `Estimated delivery in ${eta} days` })
  } catch {
    return NextResponse.json({ available: true, message: 'Delivery available (7-10 days)' })
  }
}
