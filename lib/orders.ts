/**
 * Saving an order (server only). Used by api/place-order (the customer's
 * browser) and api/payment-webhook (Razorpay telling us about a payment,
 * e.g. when the customer closed the page right after paying).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import Razorpay from 'razorpay'
import { getCfg } from '@/lib/get-config'
import type { Quote } from '@/lib/pricing'

/** What the customer chose at checkout, kept until the payment arrives */
export interface CheckoutDetails {
  items: { productId: string; colour: string; quantity: number }[]
  couponCode: string | null
  giftWrap: boolean
  giftNote: string
  addressData: Record<string, any>
  orderPrefix: string
}

export function cleanDetails(body: any): CheckoutDetails {
  const address = body?.addressData && typeof body.addressData === 'object' && !Array.isArray(body.addressData) ? body.addressData : {}
  return {
    items: Array.isArray(body?.items)
      ? body.items.map((i: any) => ({ productId: String(i?.productId || ''), colour: String(i?.colour ?? ''), quantity: Number(i?.quantity) || 0 }))
      : [],
    couponCode: body?.couponCode ? String(body.couponCode) : null,
    giftWrap: !!body?.giftWrap,
    giftNote: String(body?.giftNote || '').trim().slice(0, 150),
    addressData: address,
    orderPrefix: String(body?.orderPrefix || 'ORD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'ORD',
  }
}

export async function razorpayClient(): Promise<{ client: Razorpay; keyId: string; keySecret: string } | null> {
  const keyId     = await getCfg('setup_razorpay_key_id',     process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID)
  const keySecret = await getCfg('setup_razorpay_key_secret', process.env.RAZORPAY_KEY_SECRET)
  if (!keyId || !keySecret) return null
  return { client: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId, keySecret }
}

export async function findOrderByPayment(supabase: SupabaseClient, paymentId: string) {
  const { data } = await supabase.from('orders').select('id, order_number, total_amount')
    .eq('razorpay_payment_id', paymentId).maybeSingle()
  return data ? { orderId: data.id as string, orderNumber: data.order_number as string, total: Number(data.total_amount) } : null
}

async function notify(supabase: SupabaseClient, row: Record<string, any>) {
  try {
    await supabase.from('admin_notifications').insert({ is_read: false, created_at: new Date().toISOString(), ...row })
  } catch {}
}

export interface SaveResult {
  ok: boolean
  orderId: string
  orderNumber: string
  total: number
  alreadyExists: boolean
  error: string
}
const none = { orderId: '', orderNumber: '', total: 0, alreadyExists: false }

/**
 * Creates the order (stock locked and deducted in one transaction), then
 * tells the shop, counts the coupon and checks low stock.
 * For online payments, `paidAmount` is what Razorpay actually took.
 */
export async function saveOrder(supabase: SupabaseClient, o: {
  userId: string
  userLabel: string
  quote: Quote
  blocker: string
  details: CheckoutDetails
  method: 'cod' | 'razorpay'
  razorpayOrderId?: string | null
  razorpayPaymentId?: string | null
  paidAmount?: number
}): Promise<SaveResult> {
  const { quote, blocker, details } = o
  const isCod = o.method === 'cod'
  const paidAmount = Number(o.paidAmount) || 0

  // Money is already taken for online orders, so the order is placed for what was
  // paid, and the shop is told to check it (e.g. a price or coupon changed meanwhile)
  let reviewNote = ''
  if (!isCod && (Math.round(paidAmount) !== Math.round(quote.total) || (blocker && !quote.problems.length))) {
    reviewNote = `Paid ₹${paidAmount.toLocaleString('en-IN')} but the current total is ₹${quote.total.toLocaleString('en-IN')}${blocker ? ` (${blocker})` : ''}. Please check this order.`
  }
  const totalAmount = isCod ? quote.total : paidAmount

  const orderNumber = `${details.orderPrefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(16).slice(2, 6).toUpperCase()}`
  const { data: orderId, error: rpcError } = await supabase.rpc('place_order_atomic', {
    p_user_id:             o.userId,
    p_order_number:        orderNumber,
    p_status:              'confirmed',
    p_payment_status:      isCod ? 'pending' : 'paid',
    p_payment_method:      isCod ? 'cod' : 'razorpay',
    p_razorpay_order_id:   isCod ? null : o.razorpayOrderId || null,
    p_razorpay_payment_id: isCod ? null : o.razorpayPaymentId || null,
    p_subtotal:            quote.subtotal,
    p_shipping_charge:     quote.shipping,
    p_total_gst:           quote.gst,
    p_total_amount:        totalAmount,
    p_coupon_code:         quote.couponCode,
    p_coupon_discount:     quote.couponDiscount,
    p_address_snapshot: {
      ...details.addressData,
      gift_wrap: quote.giftWrapFee > 0,
      gift_note: quote.giftWrapFee > 0 ? details.giftNote || null : null,
      gift_wrap_fee: quote.giftWrapFee,
    },
    p_items: quote.lines.map(l => ({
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
    if (!isCod && o.razorpayPaymentId) {
      // The other path (browser or Razorpay) saved this payment's order a moment ago
      const existing = await findOrderByPayment(supabase, o.razorpayPaymentId)
      if (existing) return { ok: true, ...existing, alreadyExists: true, error: '' }
      // Paid but the order could not be made (e.g. sold out during payment): the shop must refund
      await notify(supabase, {
        type: 'new_order', title: 'Payment received but order failed — refund needed',
        message: `Payment ${o.razorpayPaymentId} of ₹${paidAmount.toLocaleString('en-IN')} by ${o.userLabel}: ${rpcError.message}`,
        reference_type: 'order', reference_id: null,
      })
      return { ok: false, ...none, error: `${rpcError.message}. Your payment was received; the shop has been told and will refund you.` }
    }
    return { ok: false, ...none, error: rpcError.message }
  }

  await notify(supabase, {
    type: 'new_order',
    title: reviewNote ? 'New Order — please check the amount' : 'New Order Received',
    message: `Order ${orderNumber} · ₹${totalAmount.toLocaleString('en-IN')} · ${isCod ? 'Cash on Delivery' : 'Online Payment'}${reviewNote ? ' · ' + reviewNote : ''}`,
    reference_type: 'order', reference_id: orderId,
  })

  if (quote.couponCode) {
    try { await supabase.rpc('increment_coupon_usage', { coupon_code: quote.couponCode }) } catch {}
  }

  // Low-stock and sold-out alerts for the shop
  try {
    const lowStockThreshold = parseInt(await getCfg('low_stock_threshold', '5'))
    const productIds = quote.lines.map(l => l.productId)
    const { data: variants } = await supabase.from('product_variants')
      .select('product_id, colour, stock, products(name)')
      .in('product_id', productIds).lte('stock', lowStockThreshold).gt('stock', 0)
    if (variants && variants.length > 0) {
      await notify(supabase, {
        type: 'low_stock', title: 'Low Stock Alert',
        message: `After order ${orderNumber}: ${variants.map((v: any) => `${v.products?.name || v.product_id} (${v.colour}): ${v.stock} left`).join(', ')}`,
        reference_type: variants.length === 1 ? 'product' : 'stock',
        reference_id: variants.length === 1 ? variants[0].product_id : null,
      })
    }
    const { data: outOfStock } = await supabase.from('product_variants')
      .select('product_id, colour, products(name)')
      .in('product_id', productIds).eq('stock', 0)
    if (outOfStock && outOfStock.length > 0) {
      await notify(supabase, {
        type: 'low_stock', title: 'Out of Stock',
        message: `After order ${orderNumber}: ${outOfStock.map((v: any) => `${v.products?.name || v.product_id} (${v.colour})`).join(', ')} is now out of stock`,
        reference_type: outOfStock.length === 1 ? 'product' : 'stock',
        reference_id: outOfStock.length === 1 ? outOfStock[0].product_id : null,
      })
    }
  } catch {}

  return { ok: true, orderId: orderId as string, orderNumber, total: totalAmount, alreadyExists: false, error: '' }
}

/** The order confirmation email, in the shape api/send-email expects */
export function orderEmailBody(r: { orderId: string; orderNumber: string; total: number }, quote: Quote, details: CheckoutDetails,
  method: 'cod' | 'razorpay', paymentId: string | null, customerEmail: string) {
  // Customer-typed address: cleaned so it shows as text in the emails
  const t = (v: any) => String(v || '').slice(0, 200).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const a = details.addressData
  return {
    type: 'order_confirmation',
    order: {
      id: r.orderId, order_number: r.orderNumber, total_amount: r.total,
      subtotal: quote.subtotal, shipping_charge: quote.shipping, total_gst: quote.gst,
      gift_wrap_fee: quote.giftWrapFee, coupon_code: quote.couponCode, coupon_discount: quote.couponDiscount,
      payment_method: method === 'cod' ? 'cod' : 'online', payment_status: method === 'cod' ? 'pending' : 'paid',
      razorpay_payment_id: paymentId,
      address_snapshot: {
        full_name: t(a.full_name), phone: t(a.phone), address_line1: t(a.address_line1),
        address_line2: t(a.address_line2), city: t(a.city), state: t(a.state), pincode: t(a.pincode),
      },
    },
    items: quote.lines.map(l => ({
      product_name: t(l.productName), colour: t(l.colour), quantity: l.quantity,
      sale_price: l.unitPrice, original_price: l.originalPrice, total: l.total,
    })),
    customerEmail,
  }
}
