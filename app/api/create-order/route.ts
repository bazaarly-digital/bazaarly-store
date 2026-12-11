import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { priceOrder, quoteBlocker } from '@/lib/pricing'
import { cleanDetails, razorpayClient } from '@/lib/orders'

/**
 * Starts an online payment. The amount is worked out here from the database
 * (prices, coupon, delivery, gift wrap) and never taken from the browser.
 * The customer's choices are kept (pending_checkouts) so the order can still
 * be saved from Razorpay's message if the customer closes the page after paying.
 */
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
    const details = cleanDetails(body)

    const rz = await razorpayClient()
    if (!rz) return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 500 })

    const quote = await priceOrder(supabase, user.id, details)
    const blocker = quoteBlocker(quote, details)
    if (blocker) return NextResponse.json({ error: blocker, quote }, { status: 400 })

    // The browser sends the total it showed; if prices changed since, stop and show the new total
    if (body.expectedTotal != null && Math.round(Number(body.expectedTotal)) !== Math.round(quote.total)) {
      return NextResponse.json({ error: 'Prices have changed. Please check the new total and pay again.', quote, priceChanged: true }, { status: 409 })
    }

    const order = await rz.client.orders.create({
      amount: Math.round(quote.total * 100),
      currency: 'INR',
      receipt: `rcpt_${Date.now()}`,
      // Kept on the Razorpay order so it can be matched to this customer when the order is placed
      notes: { user_id: user.id, coupon: quote.couponCode || '', gift_wrap: quote.giftWrapFee ? 'yes' : 'no' },
    })

    // Keep the checkout details until the payment arrives; tidy up ones older than a week
    try {
      await supabase.from('pending_checkouts').insert({ razorpay_order_id: order.id, user_id: user.id, details })
      await supabase.from('pending_checkouts').delete().lt('created_at', new Date(Date.now() - 7 * 86400000).toISOString())
    } catch {}

    return NextResponse.json({ id: order.id, amount: order.amount, currency: order.currency, key: rz.keyId, quote })
  } catch (error: any) {
    return NextResponse.json({ error: error?.error?.description || error.message || 'Could not start payment' }, { status: 500 })
  }
}
