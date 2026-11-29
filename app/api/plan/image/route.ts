// ============================================================================
// POST   /api/plan/image   — upload an exercise image (multipart form, field "file")
//                            → stores it under "<userId>/<uuid>.<ext>" in the
//                            "exercise-images" bucket, returns { url }.
// DELETE /api/plan/image?url=<publicUrl>  — remove a previously uploaded image.
// ============================================================================
import { randomUUID } from 'crypto'
import { withUser, json, apiError } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

const BUCKET = 'exercise-images'
const MAX_BYTES = 5 * 1024 * 1024 // 5 MB
const ALLOWED: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) return apiError('Expected a multipart form with a "file" field.', 400)

    const ext = ALLOWED[file.type]
    if (!ext) return apiError('Unsupported image type (use JPG, PNG, WebP or GIF).', 415)
    if (file.size > MAX_BYTES) return apiError('Image is larger than 5 MB.', 413)

    const path = `${userId}/${randomUUID()}.${ext}`
    const bytes = new Uint8Array(await file.arrayBuffer())

    const up = await supabase.storage.from(BUCKET).upload(path, bytes, {
      contentType: file.type, upsert: false,
    })
    if (up.error) throw new Error(up.error.message)

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
    return json({ url: data.publicUrl, path })
  })
}

export async function DELETE(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const url = new URL(req.url).searchParams.get('url')
    if (!url) return apiError('url query param is required.', 400)
    // Derive the storage path from the public URL and guard it to the user's folder.
    const marker = `/${BUCKET}/`
    const idx = url.indexOf(marker)
    if (idx === -1) return apiError('Not an exercise-images URL.', 400)
    const path = decodeURIComponent(url.slice(idx + marker.length))
    if (!path.startsWith(`${userId}/`)) return apiError('Not your image.', 403)

    const rm = await supabase.storage.from(BUCKET).remove([path])
    if (rm.error) throw new Error(rm.error.message)
    return json({ ok: true })
  })
}
