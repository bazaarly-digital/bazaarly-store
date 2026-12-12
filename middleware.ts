import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isStorePaused, PAUSE_BLOCKED_API, COMING_SOON_OPEN_PATHS, PREVIEW_COOKIE } from '@/lib/site'

const PROTECTED = ['/profile', '/checkout', '/orders', '/wishlist', '/cart']
const STAFF_ROLES = ['staff', 'manager', 'admin', 'superadmin']

// "Coming soon": a new shop that has not opened yet (admin → Setup → Open my store).
// Read from site_config at most every 30 seconds per server, so pages stay fast.
// Any problem reading it counts as "open": a live shop must never be hidden by an error.
let launchCache: { comingSoon: boolean; at: number } | null = null
async function isComingSoon(supabase: any): Promise<boolean> {
  if (launchCache && Date.now() - launchCache.at < 30_000) return launchCache.comingSoon
  let comingSoon = false
  try {
    const { data, error } = await supabase.from('site_config')
      .select('value').eq('key', 'store_launch_status').maybeSingle()
    comingSoon = !error && String(data?.value || '').trim() === 'coming_soon'
  } catch { comingSoon = false }
  launchCache = { comingSoon, at: Date.now() }
  return comingSoon
}

export async function middleware(request: NextRequest) {
  // Store paused by Bazaarly: show "temporarily unavailable" (503 tells Google it is temporary)
  if (isStorePaused()) {
    const p = request.nextUrl.pathname
    if (PAUSE_BLOCKED_API.some(r => p.startsWith(r))) {
      return NextResponse.json({ error: 'This store is temporarily unavailable.' }, { status: 503 })
    }
    if (!p.startsWith('/api/') && p !== '/store-paused') {
      return NextResponse.rewrite(new URL('/store-paused', request.url), { status: 503 })
    }
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet: { name: string; value: string; options: any }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  let user = null
  try {
    const { data } = await supabase.auth.getUser()
    user = data.user
  } catch {
    // Supabase unavailable — fail open for public pages, block protected routes only
    const path = request.nextUrl.pathname
    if (PROTECTED.some(r => path.startsWith(r))) {
      return NextResponse.redirect(new URL(`/login?redirect=${encodeURIComponent(path)}`, request.url))
    }
    return response
  }
  const path = request.nextUrl.pathname

  // ── Coming soon: only the shop's staff can see the store before it opens ──
  if (await isComingSoon(supabase)) {
    let staff = false
    if (user) {
      const { data: profile } = await supabase.from('profiles')
        .select('role, is_blocked').eq('id', user.id).maybeSingle()
      staff = !!profile && STAFF_ROLES.includes(profile.role) && !profile.is_blocked
    }
    if (!staff) {
      if (path.startsWith('/api/')) {
        if (PAUSE_BLOCKED_API.some(r => path.startsWith(r))) {
          return NextResponse.json({ error: 'This store is not open yet.' }, { status: 503 })
        }
      } else if (!COMING_SOON_OPEN_PATHS.some(r => path === r || path.startsWith(r + '/'))) {
        const res = NextResponse.rewrite(new URL('/coming-soon', request.url))
        if (request.cookies.get(PREVIEW_COOKIE)) res.cookies.delete(PREVIEW_COOKIE)
        return res
      }
    } else {
      // Staff preview: a short-lived cookie shows the "not open yet" bar on every page
      response.cookies.set(PREVIEW_COOKIE, '1', { path: '/', maxAge: 300, sameSite: 'lax' })
    }
  } else if (request.cookies.get(PREVIEW_COOKIE)) {
    response.cookies.delete(PREVIEW_COOKIE)
  }

  // FIX: redirect already-logged-in users away from auth pages
  if (user && (path === '/login' || path === '/signup')) {
    const redirect = request.nextUrl.searchParams.get('redirect') || '/'
    const safe = redirect.startsWith('/') ? redirect : '/'
    return NextResponse.redirect(new URL(safe, request.url))
  }

  // Only protect pages that need login — never redirect away from login/signup
  if (PROTECTED.some(r => path.startsWith(r)) && !user) {
    return NextResponse.redirect(new URL(`/login?redirect=${encodeURIComponent(path)}`, request.url))
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
