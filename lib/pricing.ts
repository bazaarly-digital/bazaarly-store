/**
 * The one place where an order's money is worked out (server only).
 *
 * Checkout shows these figures, create-order charges them on Razorpay and
 * place-order saves them. Prices, coupon and delivery always come from the
 * database, never from the customer's browser or cart rows (which the
 * customer can edit), so what is shown, charged and saved always match.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { enquiryLimit } from '@/lib/shop-text'
import { getEffectivePrice, gstIncluded } from '@/lib/utils'

export const GIFT_WRAP_FEE = 99
const DEFAULT_FREE_SHIPPING_ABOVE = 1999
const DEFAULT_SHIPPING_CHARGE = 99

export interface QuoteInput {
  items: { productId: string; colour: string; quantity: number }[]
  couponCode?: string | null
  giftWrap?: boolean
}

export interface QuoteLine {
  productId: string
  productName: string
  productSlug: string
  productImage: string
  colour: string
  quantity: number
  originalPrice: number
  unitPrice: number
  gstRate: number
  gstAmount: number
  total: number
  stock: number
}

export interface Quote {
  lines: QuoteLine[]
  subtotal: number
  couponCode: string | null
  couponType: string | null
  couponDiscount: number
  /** Why the coupon was not applied (empty when it was, or none was given) */
  couponError: string
  shipping: number
  giftWrapFee: number
  gst: number
  gstRate: number | null
  total: number
  aboveLimit: boolean
  /** Items that can't be bought as they are (removed, sold out, not enough stock) */
  problems: string[]
}

const num = (v: any) => Number(v) || 0

export async function priceOrder(supabase: SupabaseClient, userId: string, input: QuoteInput): Promise<Quote> {
  // Combine repeated lines and ignore anything malformed
  const wanted = new Map<string, { productId: string; colour: string; quantity: number }>()
  for (const i of input.items || []) {
    const qty = Math.floor(num(i?.quantity))
    if (!i?.productId || typeof i.productId !== 'string' || typeof i.colour !== 'string' || qty < 1) continue
    const key = i.productId + '|' + i.colour
    const prev = wanted.get(key)
    wanted.set(key, { productId: i.productId, colour: i.colour, quantity: (prev?.quantity || 0) + Math.min(qty, 999) })
  }
  const ids = [...new Set([...wanted.values()].map(i => i.productId))]

  const [{ data: products }, { data: cfgRows }] = await Promise.all([
    ids.length
      ? supabase.from('products')
          .select('id, name, slug, is_active, original_price, sale_price, sale_start_date, sale_end_date, gst_rate, product_images(url, is_primary, order_index), product_variants(colour, stock)')
          .in('id', ids)
      : Promise.resolve({ data: [] as any[] }),
    supabase.from('site_config').select('key, value')
      .in('key', ['free_shipping_above', 'default_shipping_charge', 'enquiry_above_amount', 'default_gst_rate']),
  ])
  const cfg: Record<string, string> = {}
  cfgRows?.forEach((r: any) => { cfg[r.key] = r.value })

  const problems: string[] = []
  const lines: QuoteLine[] = []
  for (const w of wanted.values()) {
    const p: any = (products || []).find((x: any) => x.id === w.productId)
    if (!p || p.is_active === false) { problems.push('An item in your cart is no longer available. Please remove it.'); continue }
    const variant = (p.product_variants || []).find((v: any) => v.colour === w.colour)
    if (!variant) { problems.push(`"${p.name}" (${w.colour}) is no longer available. Please remove it.`); continue }
    const stock = num(variant.stock)
    if (stock < w.quantity) {
      problems.push(stock > 0
        ? `Only ${stock} left of "${p.name}" (${w.colour}). Please reduce the quantity.`
        : `"${p.name}" (${w.colour}) is sold out. Please remove it.`)
    }
    const unitPrice = getEffectivePrice({
      originalPrice: num(p.original_price), salePrice: p.sale_price ? num(p.sale_price) : null,
      saleStartDate: p.sale_start_date || null, saleEndDate: p.sale_end_date || null,
    })
    const images = [...(p.product_images || [])].sort((a: any, b: any) =>
      (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || num(a.order_index) - num(b.order_index))
    lines.push({
      productId: p.id, productName: p.name, productSlug: p.slug, productImage: images[0]?.url || '',
      colour: w.colour, quantity: w.quantity, originalPrice: num(p.original_price), unitPrice,
      gstRate: num(p.gst_rate) || num(cfg.default_gst_rate), gstAmount: 0,
      total: unitPrice * w.quantity, stock,
    })
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0)

  // ── Coupon: same rules the cart page shows, enforced here ──
  let couponCode: string | null = null
  let couponType: string | null = null
  let couponDiscount = 0
  let couponError = ''
  let freeShippingCoupon = false
  const code = (input.couponCode || '').trim().toUpperCase()
  if (code) {
    const { data: c } = await supabase.from('coupons').select('*').eq('code', code).eq('is_active', true).maybeSingle()
    if (!c) couponError = 'This coupon is not valid any more.'
    else if (c.expiry_date && new Date(c.expiry_date) < new Date()) couponError = 'This coupon has expired.'
    else if (c.max_usage_count && num(c.usage_count) >= num(c.max_usage_count)) couponError = 'This coupon has reached its usage limit.'
    else if (num(c.min_order_value) > 0 && subtotal < num(c.min_order_value)) couponError = `This coupon needs a minimum order of ₹${num(c.min_order_value).toLocaleString('en-IN')}.`
    else {
      if (c.per_user_limit) {
        const { count } = await supabase.from('orders').select('id', { count: 'exact', head: true })
          .eq('user_id', userId).eq('coupon_code', c.code)
        if ((count || 0) >= num(c.per_user_limit)) couponError = 'You have already used this coupon the maximum number of times.'
      }
      if (!couponError) {
        couponCode = c.code
        couponType = c.type
        if (c.type === 'percentage') couponDiscount = Math.round(subtotal * Math.min(num(c.value), 100) / 100)
        else if (c.type === 'flat' || c.type === 'fixed') couponDiscount = Math.min(num(c.value), subtotal)
        else if (c.type === 'free_shipping') freeShippingCoupon = true
      }
    }
  }

  // ── Delivery: free above the shop's amount (on the item total), or with a free-shipping coupon ──
  const freeAbove = cfg.free_shipping_above ? num(cfg.free_shipping_above) : DEFAULT_FREE_SHIPPING_ABOVE
  const charge = cfg.default_shipping_charge != null && cfg.default_shipping_charge !== '' ? num(cfg.default_shipping_charge) : DEFAULT_SHIPPING_CHARGE
  const shipping = lines.length === 0 || freeShippingCoupon || subtotal >= freeAbove ? 0 : charge

  const giftWrapFee = input.giftWrap ? GIFT_WRAP_FEE : 0

  // ── GST is inside the prices; the coupon reduces each item's share evenly ──
  const keep = subtotal > 0 ? Math.max(0, subtotal - couponDiscount) / subtotal : 0
  for (const l of lines) l.gstAmount = gstIncluded(l.total * keep, l.gstRate)
  const gst = lines.reduce((s, l) => s + l.gstAmount, 0)
  const rates = [...new Set(lines.map(l => l.gstRate))]

  const limit = enquiryLimit({ enquiry_above_amount: String(cfg.enquiry_above_amount ?? '') })

  return {
    lines, subtotal, couponCode, couponType, couponDiscount, couponError, shipping, giftWrapFee,
    gst, gstRate: rates.length === 1 ? rates[0] : null,
    total: Math.max(0, subtotal - couponDiscount + shipping + giftWrapFee),
    aboveLimit: limit > 0 && subtotal > limit,
    problems,
  }
}

/** Why this quote can't be paid for or ordered (empty string when it can) */
export function quoteBlocker(q: Quote, input: QuoteInput): string {
  if (q.problems.length) return q.problems[0]
  if (q.lines.length === 0) return 'Your cart is empty.'
  if (q.aboveLimit) return 'This order is above the online limit. Please order on WhatsApp from your cart.'
  if ((input.couponCode || '').trim() && q.couponError) return q.couponError + ' Please remove it and try again.'
  if (q.total <= 0) return 'Invalid order amount.'
  return ''
}
