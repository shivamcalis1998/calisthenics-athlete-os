import { withUser, json, apiError, readJson } from '@/lib/api/http'
import { config, seal, type Provider } from '@/lib/api/ai-provider'
export const dynamic = 'force-dynamic'
export function GET() {
  return withUser(async ({user,supabase}) => {
    if (user.app_metadata.role !== 'admin') return apiError('Admin access required.',403)
    const settings = await config(supabase)
    return json({provider:settings.provider, configured:Boolean(settings.key)})
  })
}
export function POST(req: Request) {
  return withUser(async ({user,supabase}) => {
    if (user.app_metadata.role !== 'admin') return apiError('Admin access required.',403)
    const {provider,key} = await readJson<{provider:Provider;key:string}>(req)
    if (!['gemini','openai','anthropic'].includes(provider) || typeof key !== 'string' || !key.trim() || key.length > 4096) return apiError('Choose a provider and enter its API key.')
    const {error} = await supabase.from('platform_ai').upsert({id:1,provider,encrypted_key:seal(provider,key.trim())})
    if (error) return apiError('Could not save settings. Check the platform AI migration and admin permissions.',503)
    return json({ok:true})
  })
}
