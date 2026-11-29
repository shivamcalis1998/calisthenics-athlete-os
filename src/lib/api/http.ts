// ============================================================================
// Shared helpers for the backend API route handlers (app/api/**).
// Every endpoint is RLS-scoped to the signed-in user.
// ============================================================================
import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { getSupabaseServer } from '@/lib/supabase/server'

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status })
}

export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status })
}

export interface ApiCtx {
  supabase: SupabaseClient
  user: User
  userId: string
}

/**
 * Resolve the authenticated user and hand a bound Supabase client to the
 * handler. Returns 503 when Supabase is unconfigured (local test mode) and
 * 401 when there is no valid session. Uncaught errors become 500s.
 */
export async function withUser(
  handler: (ctx: ApiCtx) => Promise<Response> | Response,
): Promise<Response> {
  const supabase = getSupabaseServer()
  if (!supabase) {
    return apiError('Supabase is not configured (running in local test mode).', 503)
  }
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) return apiError('Not authenticated.', 401)

  try {
    return await handler({ supabase, user, userId: user.id })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unexpected server error.'
    return apiError(message, 500)
  }
}

/** Parse a JSON request body, returning {} on empty/invalid input. */
export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T
  } catch {
    return {} as T
  }
}

/** Throw if a Supabase query returned an error (surfaced as a 500/400). */
export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}
