export function formatPrice(amount: number): string {
  return '₹' + Number(amount).toLocaleString('en-IN')
}

export function getEffectivePrice(product: { originalPrice: number; salePrice: number | null; saleStartDate: string | null; saleEndDate: string | null }): number {
  if (!product.salePrice) return product.originalPrice
  const now = new Date()
  if (product.saleStartDate && now < new Date(product.saleStartDate)) return product.originalPrice
  if (product.saleEndDate && now > new Date(product.saleEndDate)) return product.originalPrice
  return product.salePrice
}

export function getShippingCharge(subtotal: number, freeAbove: number, charge: number): number {
  return subtotal >= freeAbove ? 0 : charge
}

export function calculateGst(price: number, rate: number): number {
  return Math.round((price * rate) / 100)
}

// Prices INCLUDE GST (decision 53): the customer pays the price shown.
// These work out how much of a price is GST.

/** GST already inside a price: ₹10,500 at 5% → ₹500 */
export function gstIncluded(amount: number, rate: number): number {
  return rate > 0 ? Math.round((amount * rate) / (100 + rate)) : 0
}

/**
 * GST inside a cart, item by item (each product has its own rate), after a
 * coupon discount shared out evenly. Also returns the rate when all items share one.
 */
export function cartGst(items: { salePrice: number | null; originalPrice: number; quantity: number; gstRate: number }[], discount = 0): { gst: number; rate: number | null } {
  const lines = items.map(i => ({ amount: (i.salePrice ?? i.originalPrice) * i.quantity, rate: Number(i.gstRate) || 0 }))
  const sub = lines.reduce((s, l) => s + l.amount, 0)
  const keep = sub > 0 ? Math.max(0, sub - discount) / sub : 0
  const gst = lines.reduce((s, l) => s + gstIncluded(l.amount * keep, l.rate), 0)
  const rates = [...new Set(lines.map(l => l.rate))]
  return { gst, rate: rates.length === 1 ? rates[0] : null }
}

/**
 * Was this order's GST included in its prices (new orders), or added on top
 * (orders placed before prices included GST)?
 */
export function orderGstIncluded(o: { subtotal?: any; coupon_discount?: any; shipping_charge?: any; total_gst?: any; gst_amount?: any; total_amount?: any; address_snapshot?: any }): boolean {
  const n = (v: any) => Number(v) || 0
  const addedOnTop = n(o.subtotal) - n(o.coupon_discount) + n(o.shipping_charge) + n(o.total_gst || o.gst_amount)
  const goodsTotal = n(o.total_amount) - n(o.address_snapshot?.gift_wrap_fee)
  return !(n(o.total_gst || o.gst_amount) > 0 && Math.abs(addedOnTop - goodsTotal) <= 2)
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ')
}

export const INDIAN_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana',
  'Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur',
  'Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana',
  'Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'
]
