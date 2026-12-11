import { NextResponse } from 'next/server'
import Razorpay from 'razorpay'
import { createClient } from '@supabase/supabase-js'
import { getCfg } from '@/lib/get-config'
import { priceOrder, quoteBlocker } from '@/lib/pricing'

/**
 * Starts an online payment. The amount is worked out here from the database
 * (prices, coupon, delivery, gift wrap) and never taken from the browser.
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
    const input = { items: Array.isArray(body.items) ? body.items : [], couponCode: body.couponCode || null, giftWrap: !!body.giftWrap }

    const keyId     = await getCfg('setup_razorpay_key_id',     process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID)
    const keySecret = await getCfg('setup_razorpay_key_secret', process.env.RAZORPAY_KEY_SECRET)
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 500 })
    }

    const quote = await priceOrder(supabase, user.id, input)
    const blocker = quoteBlocker(quote, input)
    if (blocker) return NextResponse.json({ error: blocker, quote }, { status: 400 })

    // The browser sends the total it showed; if prices changed since, stop and show the new total
    if (body.expectedTotal != null && Math.round(Number(body.expectedTotal)) !== Math.round(quote.total)) {
      return NextResponse.json({ error: 'Prices have changed. Please check the new total and pay again.', quote, priceChanged: true }, { status: 409 })
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret })
    const order = await razorpay.orders.create({
      amount: Math.round(quote.total * 100),
      currency: 'INR',
      receipt: `rcpt_${Date.now()}`,
      // Kept on the Razorpay order so it can be matched to this customer when the order is placed
      notes: { user_id: user.id, coupon: quote.couponCode || '', gift_wrap: quote.giftWrapFee ? 'yes' : 'no' },
    })
    return NextResponse.json({ id: order.id, amount: order.amount, currency: order.currency, key: keyId, quote })
  } catch (error: any) {
    return NextResponse.json({ error: error?.error?.description || error.message || 'Could not start payment' }, { status: 500 })
  }
}
