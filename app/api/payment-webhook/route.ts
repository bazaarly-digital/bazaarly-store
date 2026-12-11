import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'
import { getCfg } from '@/lib/get-config'
import { priceOrder, quoteBlocker } from '@/lib/pricing'
import { cleanDetails, findOrderByPayment, orderEmailBody, razorpayClient, saveOrder } from '@/lib/orders'

/**
 * Razorpay calls this for every payment (set up in Razorpay Dashboard →
 * Settings → Webhooks; see SETUP.md). If the customer closed the page right
 * after paying, the order is saved here from the details kept at checkout.
 * If the browser already saved it, nothing more happens.
 *
 * Not blocked when the store is paused: money already taken must be recorded.
 */
export async function POST(request: Request) {
  const raw = await request.text()

  // ── Only accept messages really sent by Razorpay ──
  const secret = await getCfg('setup_razorpay_webhook_secret', process.env.RAZORPAY_WEBHOOK_SECRET)
  if (!secret) return NextResponse.json({ error: 'Webhook secret not set' }, { status: 500 })
  const given = request.headers.get('x-razorpay-signature') || ''
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex')
  if (given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  let event: any
  try { event = JSON.parse(raw) } catch { return NextResponse.json({ error: 'Bad body' }, { status: 400 }) }
  if (!['payment.captured', 'payment.authorized', 'order.paid'].includes(event?.event)) {
    return NextResponse.json({ ok: true, ignored: event?.event || 'unknown' })
  }
  const payment = event?.payload?.payment?.entity
  if (!payment?.id || !payment?.order_id) return NextResponse.json({ ok: true, ignored: 'no payment' })

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const notify = (title: string, message: string) => supabase.from('admin_notifications').insert({
    type: 'new_order', title, message, reference_type: 'order', reference_id: null, is_read: false, created_at: new Date().toISOString(),
  })

  try {
    // Already saved by the customer's browser (the usual case)
    if (await findOrderByPayment(supabase, payment.id)) return NextResponse.json({ ok: true, existing: true })

    const rz = await razorpayClient()
    if (!rz) return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 500 })

    // Read the payment from Razorpay itself rather than trusting the message's copy
    let current = await rz.client.payments.fetch(payment.id)
    if (current.status === 'authorized') {
      current = await rz.client.payments.capture(payment.id, current.amount, 'INR')
    }
    if (current.status !== 'captured') return NextResponse.json({ ok: true, ignored: `payment ${current.status}` })
    const paidAmount = Number(current.amount) / 100

    const { data: pending } = await supabase.from('pending_checkouts').select('user_id, details')
      .eq('razorpay_order_id', current.order_id).maybeSingle()
    if (!pending) {
      await notify('Payment received without order details',
        `Payment ${payment.id} of ₹${paidAmount.toLocaleString('en-IN')} (${current.email || current.contact || 'unknown customer'}) has no checkout details. Please check Razorpay and contact the customer.`)
      return NextResponse.json({ ok: true, noDetails: true })
    }

    const details = cleanDetails(pending.details)
    // The customer's email (for the confirmation); Razorpay's copy if the lookup fails
    let customerEmail = String(current.email || '')
    try {
      const { data: u } = await supabase.auth.admin.getUserById(pending.user_id)
      if (u?.user?.email) customerEmail = u.user.email
    } catch {}
    const quote = await priceOrder(supabase, pending.user_id, details)
    const saved = await saveOrder(supabase, {
      userId: pending.user_id, userLabel: customerEmail || pending.user_id, quote, blocker: quoteBlocker(quote, details), details,
      method: 'razorpay', razorpayOrderId: current.order_id, razorpayPaymentId: payment.id, paidAmount,
    })
    if (!saved.ok) return NextResponse.json({ ok: true, failed: saved.error })   // the shop was told to refund

    try { await supabase.from('pending_checkouts').delete().eq('razorpay_order_id', current.order_id) } catch {}
    if (!saved.alreadyExists) {
      // The customer left before seeing the confirmation: empty their saved cart and email them
      try { await supabase.from('carts').delete().eq('user_id', pending.user_id) } catch {}
      if (customerEmail) {
        try {
          await fetch(new URL('/api/send-email', request.url), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderEmailBody(saved, quote, details, 'razorpay', payment.id, customerEmail)),
          })
        } catch {}
      }
    }
    return NextResponse.json({ ok: true, orderId: saved.orderId })
  } catch (error: any) {
    // A 500 makes Razorpay try again later
    return NextResponse.json({ error: error?.error?.description || error.message || 'Failed' }, { status: 500 })
  }
}
