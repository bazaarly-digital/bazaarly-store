import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendStoreEmail } from '@/lib/email'

/**
 * Contact form: saves the message and sends the auto-reply + shop notice.
 * Limits stop it being used to send emails in the shop's name:
 * at most 3 messages per email address per hour, 5 per visitor (IP) per hour,
 * and 30 messages per 10 minutes for the whole store.
 */
const recent = new Map<string, number[]>()   // visitor IP → times (per server instance)
const HOUR = 3600_000

function tooManyFromIp(ip: string) {
  const now = Date.now()
  const times = (recent.get(ip) || []).filter(t => now - t < HOUR)
  times.push(now)
  recent.set(ip, times)
  if (recent.size > 5000) recent.clear()
  return times.length > 5
}

export async function POST(request: Request) {
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }) }
  const name = String(body?.name || '').trim().slice(0, 80)
  const email = String(body?.email || '').trim().toLowerCase().slice(0, 120)
  const phone = String(body?.phone || '').replace(/[^\d+\s-]/g, '').trim().slice(0, 20)
  const message = String(body?.message || '').trim().slice(0, 3000)
  if (!name || !message) return NextResponse.json({ error: 'Please enter your name and message.' }, { status: 400 })
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(email)) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  if (tooManyFromIp(ip)) return NextResponse.json({ error: 'Too many messages. Please try again later or contact us on WhatsApp.' }, { status: 429 })

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const since = (ms: number) => new Date(Date.now() - ms).toISOString()
  const [{ count: fromEmail }, { count: storeWide }] = await Promise.all([
    supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', since(HOUR)),
    supabase.from('contact_messages').select('id', { count: 'exact', head: true }).gte('created_at', since(10 * 60_000)),
  ])
  if ((fromEmail || 0) >= 3 || (storeWide || 0) >= 30) {
    return NextResponse.json({ error: 'Too many messages. Please try again later or contact us on WhatsApp.' }, { status: 429 })
  }

  const { error } = await supabase.from('contact_messages').insert({
    name, email, phone: phone || null, message, created_at: new Date().toISOString(),
  })
  if (error) return NextResponse.json({ error: 'Could not send your message. Please try again.' }, { status: 500 })

  // The message is saved even if the email service is down
  await sendStoreEmail({ type: 'contact_message', name, customerEmail: email, phone, message }).catch(() => null)
  return NextResponse.json({ success: true })
}
