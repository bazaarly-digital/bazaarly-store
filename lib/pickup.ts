// Shiprocket pickup PIN code for this shop (each shop ships from its own address).
const PIN = /^[1-9]\d{5}$/

/** Where parcels are picked up: the shop's own setting, else the PIN code in its address. '' if neither. */
export function pickupPincode(cfg: Record<string, string>, envFallback?: string): string {
  const own = String(cfg.shiprocket_pickup_pincode || envFallback || '').trim()
  if (PIN.test(own)) return own
  const fromAddress = String(cfg.business_address || '').match(/\b[1-9]\d{5}\b/)
  return fromAddress ? fromAddress[0] : ''
}
