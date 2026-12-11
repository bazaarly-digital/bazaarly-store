import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getCfg } from '@/lib/get-config'
import crypto from 'crypto'
import Razorpay from 'razorpay'
import { priceOrder, quoteBlocker } from '@/lib/pricing'

// Single server-side route that handles the complete order flow:
// 1. Validate auth
// 2. Lock stock rows (FOR UPDATE) — prevents race conditions
// 3. Check stock availability for every item
// 4. Create order + order_items
// 5. Deduct stock atomically
// All in one DB transaction — two simultaneous orders can never both succeed if stock = 1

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
    const {
      items,          // [{ productId, colour, quantity }] — prices are looked up here
      addressData,
      paymentMethod,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      couponCode,
      giftWrap,
      giftNote,
      expectedTotal,
      orderPrefix,
    } = body
    const isCod = paymentMethod === 'cod'
    const input = { items: Array.isArray(items) ? items : [], couponCode: couponCode || null, giftWrap: !!giftWrap }

    // ── Online payment: confirm with Razorpay that this customer really paid ──
    let paidAmount = 0
    if (!isCod) {
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return NextResponse.json({ error: 'Payment details missing. If money was taken, please contact us.' }, { status: 400 })
      }
      const keyId     = await getCfg('setup_razorpay_key_id',     process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID)
      const keySecret = await getCfg('setup_razorpay_key_secret', process.env.RAZORPAY_KEY_SECRET)
      if (!keyId || !keySecret) return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 500 })

      const expected = crypto.createHmac('sha256', keySecret).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest('hex')
      const given = String(razorpaySignature)
      if (given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given))) {
        return NextResponse.json({ error: 'Payment could not be verified. If money was taken, please contact us.' }, { status: 400 })
      }

      // Same payment sent twice (double click, retry): return the order already made
      const { data: existing } = await supabase.from('orders').select('id, order_number, total_amount')
        .eq('razorpay_payment_id', razorpayPaymentId).maybeSingle()
      if (existing) return NextResponse.json({ success: true, orderId: existing.id, orderNumber: existing.order_number, total: Number(existing.total_amount) })

      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret })
      const [rzOrder, rzPayment] = await Promise.all([
        razorpay.orders.fetch(razorpayOrderId),
        razorpay.payments.fetch(razorpayPaymentId),
      ])
      if ((rzOrder.notes as any)?.user_id !== user.id || rzPayment.order_id !== razorpayOrderId) {
        return NextResponse.json({ error: 'This payment does not belong to this order. Please contact us.' }, { status: 400 })
      }
      if (rzPayment.status === 'authorized') {
        await razorpay.payments.capture(razorpayPaymentId, rzPayment.amount, 'INR')
      } else if (rzPayment.status !== 'captured') {
        return NextResponse.json({ error: 'Payment was not completed. Please try again.' }, { status: 400 })
      }
      paidAmount = Number(rzPayment.amount) / 100
    }

    // ── Work out the order from the database (never from the browser) ──
    const quote = await priceOrder(supabase, user.id, input)
    const blocker = quoteBlocker(quote, input)
    let reviewNote = ''
    if (isCod) {
      if (blocker) return NextResponse.json({ error: blocker, quote }, { status: 400 })
      if (expectedTotal != null && Math.round(Number(expectedTotal)) !== Math.round(quote.total)) {
        return NextResponse.json({ error: 'Prices have changed. Please check the new total and place the order again.', quote, priceChanged: true }, { status: 409 })
      }
    } else if (Math.round(paidAmount) !== Math.round(quote.total) || (blocker && !quote.problems.length)) {
      // Money is already taken, so the order is still placed for what was paid,
      // and the shop is told to check it (e.g. a price or coupon changed during payment)
      reviewNote = `Paid ₹${paidAmount.toLocaleString('en-IN')} but the current total is ₹${quote.total.toLocaleString('en-IN')}${blocker ? ` (${blocker})` : ''}. Please check this order.`
    }
    const totalAmount = isCod ? quote.total : paidAmount

    // ── Lock stock, create the order and deduct stock in one transaction ──
    const orderNumber = `${orderPrefix || 'ORD'}-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${Math.random().toString(16).slice(2,6).toUpperCase()}`
    const address = addressData && typeof addressData === 'object' ? addressData : {}

    const { data: result, error: rpcError } = await supabase.rpc('place_order_atomic', {
      p_user_id:            user.id,
      p_order_number:       orderNumber,
      p_status:             'confirmed',
      p_payment_status:     isCod ? 'pending' : 'paid',
      p_payment_method:     isCod ? 'cod' : 'razorpay',
      p_razorpay_order_id:  isCod ? null : razorpayOrderId,
      p_razorpay_payment_id: isCod ? null : razorpayPaymentId,
      p_subtotal:           quote.subtotal,
      p_shipping_charge:    quote.shipping,
      p_total_gst:          quote.gst,
      p_total_amount:       totalAmount,
      p_coupon_code:        quote.couponCode,
      p_coupon_discount:    quote.couponDiscount,
      p_address_snapshot:   {
        ...address,
        gift_wrap: quote.giftWrapFee > 0,
        gift_note: quote.giftWrapFee > 0 ? String(giftNote || '').trim().slice(0, 150) || null : null,
        gift_wrap_fee: quote.giftWrapFee,
      },
      p_items:              quote.lines.map(l => ({
        product_id:     l.productId,
        product_name:   l.productName,
        product_image:  l.productImage,
        colour:         l.colour,
        quantity:       l.quantity,
        original_price: l.originalPrice,
        sale_price:     l.unitPrice,
        gst_rate:       l.gstRate,
        gst_amount:     l.gstAmount,   // GST inside the price (prices include GST)
        total:          l.total,
      })),
    })

    if (rpcError) {
      if (!isCod) {
        // Paid but the order could not be made (e.g. sold out during payment): the shop must refund
        try {
          await supabase.from('admin_notifications').insert({
            type: 'new_order', title: 'Payment received but order failed — refund needed',
            message: `Payment ${razorpayPaymentId} of ₹${paidAmount.toLocaleString('en-IN')} by ${user.email || user.id}: ${rpcError.message}`,
            reference_type: 'order', reference_id: null, is_read: false, created_at: new Date().toISOString(),
          })
        } catch {}
        return NextResponse.json({ error: `${rpcError.message}. Your payment was received; the shop has been told and will refund you.` }, { status: 400 })
      }
      return NextResponse.json({ error: rpcError.message }, { status: 400 })
    }

    // Notify admin of new order
    try {
      await supabase.from('admin_notifications').insert({
        type: 'new_order',
        title: reviewNote ? 'New Order — please check the amount' : 'New Order Received',
        message: `Order ${orderNumber} · ₹${totalAmount.toLocaleString('en-IN')} · ${isCod ? 'Cash on Delivery' : 'Online Payment'}${reviewNote ? ' · ' + reviewNote : ''}`,
        reference_type: 'order',
        reference_id: result,
        is_read: false,
        created_at: new Date().toISOString(),
      })
    } catch {}

    // Count the coupon as used
    if (quote.couponCode) {
      await supabase.rpc('increment_coupon_usage', { coupon_code: quote.couponCode })
    }

    // Check for low-stock variants and fire admin notification (non-blocking)
    try {
      const lowStockThreshold = parseInt(await getCfg('low_stock_threshold', '5'))
      const productIds = quote.lines.map(l => l.productId)
      const { data: variants } = await supabase
        .from('product_variants')
        .select('product_id, colour, stock, products(name)')
        .in('product_id', productIds)
        .lte('stock', lowStockThreshold)
        .gt('stock', 0)

      if (variants && variants.length > 0) {
        const messages = variants.map((v: any) =>
          `${(v.products as any)?.name || v.product_id} (${v.colour}): ${v.stock} left`
        ).join(', ')
        await supabase.from('admin_notifications').insert({
          type: 'low_stock',
          title: 'Low Stock Alert',
          message: `After order ${orderNumber}: ${messages}`,
          reference_type: variants.length === 1 ? 'product' : 'stock',
          reference_id:   variants.length === 1 ? variants[0].product_id : null,
          is_read: false,
          created_at: new Date().toISOString(),
        })
      }
      // Also check for out-of-stock (stock === 0)
      const { data: outOfStock } = await supabase
        .from('product_variants')
        .select('product_id, colour, products(name)')
        .in('product_id', productIds)
        .eq('stock', 0)
      if (outOfStock && outOfStock.length > 0) {
        const names = outOfStock.map((v: any) =>
          `${(v.products as any)?.name || v.product_id} (${v.colour})`
        ).join(', ')
        await supabase.from('admin_notifications').insert({
          type: 'low_stock',
          title: 'Out of Stock',
          message: `After order ${orderNumber}: ${names} is now out of stock`,
          reference_type: outOfStock.length === 1 ? 'product' : 'stock',
          reference_id:   outOfStock.length === 1 ? outOfStock[0].product_id : null,
          is_read: false,
          created_at: new Date().toISOString(),
        })
      }
    } catch {}

    return NextResponse.json({ success: true, orderId: result, orderNumber, total: totalAmount, quote })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
