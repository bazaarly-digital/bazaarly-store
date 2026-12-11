import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'
import { priceOrder, quoteBlocker } from '@/lib/pricing'
import { cleanDetails, findOrderByPayment, orderEmailBody, razorpayClient, saveOrder } from '@/lib/orders'
import { sendStoreEmail } from '@/lib/email'

// Saves the customer's order:
// - Cash on delivery: priced on the server and saved
// - Online: only after Razorpay confirms this customer really paid
// Stock is locked, checked and deducted in one database transaction
// (place_order_atomic), so two orders can never both get the last piece.
// api/payment-webhook saves the same order if the customer closes the page
// right after paying; whichever comes first wins, the other gets the same order.

export async function POST(request: Request) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

    const body = await request.json()
    const { paymentMethod, razorpayOrderId, razorpayPaymentId, razorpaySignature, expectedTotal } = body
    const details = cleanDetails(body)
    const isCod = paymentMethod === 'cod'

    // ── Online payment: confirm with Razorpay that this customer really paid ──
    let paidAmount = 0
    if (!isCod) {
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return NextResponse.json({ error: 'Payment details missing. If money was taken, please contact us.' }, { status: 400 })
      }
      const rz = await razorpayClient()
      if (!rz) return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 500 })

      const expected = crypto.createHmac('sha256', rz.keySecret).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest('hex')
      const given = String(razorpaySignature)
      if (given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given))) {
        return NextResponse.json({ error: 'Payment could not be verified. If money was taken, please contact us.' }, { status: 400 })
      }

      // Already saved (double click, retry, or Razorpay's message came first)
      const existing = await findOrderByPayment(supabase, razorpayPaymentId)
      if (existing) return NextResponse.json({ success: true, ...existing, alreadyExists: true })

      const [rzOrder, rzPayment] = await Promise.all([
        rz.client.orders.fetch(razorpayOrderId),
        rz.client.payments.fetch(razorpayPaymentId),
      ])
      if ((rzOrder.notes as any)?.user_id !== user.id || rzPayment.order_id !== razorpayOrderId) {
        return NextResponse.json({ error: 'This payment does not belong to this order. Please contact us.' }, { status: 400 })
      }
      if (rzPayment.status === 'authorized') {
        await rz.client.payments.capture(razorpayPaymentId, rzPayment.amount, 'INR')
      } else if (rzPayment.status !== 'captured') {
        return NextResponse.json({ error: 'Payment was not completed. Please try again.' }, { status: 400 })
      }
      paidAmount = Number(rzPayment.amount) / 100
    }

    // ── Work out the order from the database (never from the browser) ──
    const quote = await priceOrder(supabase, user.id, details)
    const blocker = quoteBlocker(quote, details)
    if (isCod) {
      if (blocker) return NextResponse.json({ error: blocker, quote }, { status: 400 })
      if (expectedTotal != null && Math.round(Number(expectedTotal)) !== Math.round(quote.total)) {
        return NextResponse.json({ error: 'Prices have changed. Please check the new total and place the order again.', quote, priceChanged: true }, { status: 409 })
      }
    }

    const saved = await saveOrder(supabase, {
      userId: user.id, userLabel: user.email || user.id, quote, blocker, details,
      method: isCod ? 'cod' : 'razorpay', razorpayOrderId, razorpayPaymentId, paidAmount,
    })
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 400 })

    if (!isCod) {
      try { await supabase.from('pending_checkouts').delete().eq('razorpay_order_id', razorpayOrderId) } catch {}
    }
    // Confirmation email from the server (not when the order was already saved and emailed)
    if (!saved.alreadyExists && user.email) {
      await sendStoreEmail(orderEmailBody(saved, quote, details, isCod ? 'cod' : 'razorpay', isCod ? null : razorpayPaymentId, user.email)).catch(() => null)
    }
    return NextResponse.json({ success: true, orderId: saved.orderId, orderNumber: saved.orderNumber, total: saved.total, alreadyExists: saved.alreadyExists, quote })
  } catch (error: any) {
    return NextResponse.json({ error: error?.error?.description || error.message }, { status: 500 })
  }
}
