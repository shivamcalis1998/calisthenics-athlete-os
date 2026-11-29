import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except Next internals, PWA files (manifest,
     * service worker) and static assets — those must be served directly,
     * not auth-gated.
     */
    '/((?!_next/static|_next/image|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|js|css|woff2?|ttf|webmanifest|txt|xml)$).*)',
  ],
}
