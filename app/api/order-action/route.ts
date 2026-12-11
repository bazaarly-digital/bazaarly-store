/**
 * Customer order actions: cancel a confirmed order, or request a return.
 *
 * Runs on the server so the browser never needs write access to `orders`
 * or the internal API secret. Checks that the logged-in customer owns the
 * order and that the order is in the right state before changing it.
 */
import { NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { getCfg } from '@/lib/get-config'
import { restoreOrderStock } from '@/lib/stock'

type Action = 'cancel' | 'return'

export async function POST(request: Request) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 })

  let orderId: unknown, action: unknown, reason: unknown
  try {
    ;({ orderId, action, reason } = await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  if (typeof orderId !== 'string' || (action !== 'cancel' && action !== 'return')) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  const text = String(reason ?? '').trim().slice(0, 500)
  if (!text) return NextResponse.json({ error: 'Please tell us the reason.' }, { status: 400 })

  const admin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: order } = await admin
    .from('orders')
    .select('id, user_id, status, updated_at')
    .eq('id', orderId)
    .maybeSingle()
  if (!order || order.user_id !== user.id) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
  }

  if ((action as Action) === 'cancel') {
    if (order.status !== 'confirmed') {
      return NextResponse.json({ error: 'This order can no longer be cancelled.' }, { status: 409 })
    }
    // Only cancel if it is still confirmed (guards against a double click or a race with the admin)
    const { data: updated, error } = await admin
      .from('orders')
      .update({ status: 'cancelled', notes: `Customer cancelled: ${text}` })
      .eq('id', orderId)
      .eq('status', 'confirmed')
      .select('id')
    if (error || !updated?.length) {
      return NextResponse.json({ error: 'Could not cancel order. Please contact support.' }, { status: 409 })
    }

    // Put the items back in stock right here (and tell customers waiting for a restock).
    // If it fails, the shop is told to update stock by hand.
    const stockError = await restoreOrderStock(admin, orderId)
    if (stockError) {
      await admin.from('admin_notifications').insert({
        type: 'low_stock', title: 'Stock not restored — please update by hand',
        message: `Order ${orderId.slice(0, 8).toUpperCase()} was cancelled by the customer but its stock could not be added back: ${stockError}`,
        reference_type: 'order', reference_id: orderId, is_read: false,
      })
    }
    return NextResponse.json({ success: true, status: 'cancelled' })
  }

  // Return request
  if (order.status !== 'delivered') {
    return NextResponse.json({ error: 'Returns can only be requested for delivered orders.' }, { status: 409 })
  }
  const windowDays = Number(await getCfg('return_window_days', '7')) || 7
  const deliveredAt = order.updated_at ? new Date(order.updated_at) : null
  const daysSinceDelivery = deliveredAt ? (Date.now() - deliveredAt.getTime()) / 86_400_000 : Infinity
  if (daysSinceDelivery > windowDays) {
    return NextResponse.json({ error: 'The return window for this order has closed.' }, { status: 409 })
  }

  const { data: updated, error } = await admin
    .from('orders')
    .update({ status: 'return_requested', return_reason: text })
    .eq('id', orderId)
    .eq('status', 'delivered')
    .select('id')
  if (error || !updated?.length) {
    return NextResponse.json({ error: 'Could not submit return request. Please try again.' }, { status: 409 })
  }

  await admin.from('admin_notifications').insert({
    type: 'return_request',
    title: 'Return Request',
    message: `Order ${orderId.slice(0, 8).toUpperCase()}: ${text.slice(0, 120)}`,
    reference_type: 'order',
    reference_id: orderId,
    is_read: false,
  })

  return NextResponse.json({ success: true, status: 'return_requested' })
}
