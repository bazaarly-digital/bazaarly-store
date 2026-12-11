import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { priceOrder, quoteBlocker } from '@/lib/pricing'

/** Checkout asks here for the figures to show, so they match what is charged */
export async function POST(request: Request) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

    const body = await request.json()
    const input = { items: Array.isArray(body.items) ? body.items : [], couponCode: body.couponCode || null, giftWrap: !!body.giftWrap }
    const quote = await priceOrder(supabase, user.id, input)
    return NextResponse.json({ quote, blocker: quoteBlocker(quote, input) })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Could not work out the total' }, { status: 500 })
  }
}
