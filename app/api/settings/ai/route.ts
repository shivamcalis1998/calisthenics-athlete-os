import { withUser, json, apiError, readJson } from '@/lib/api/http'
import { canEncrypt, seal, type Provider } from '@/lib/api/ai-provider'
export const dynamic = 'force-dynamic'
export function GET() {
  return withUser(async ({supabase}) => {
    const {data,error} = await supabase.from('platform_ai').select('provider').eq('id',1).maybeSingle()
    if (error) return apiError('Could not load the shared coach settings. Check the platform AI migration.',503)
    return json({provider:data?.provider ?? 'gemini', configured:Boolean(data || process.env.GEMINI_API_KEY), canSave:canEncrypt()})
  })
}
export function POST(req: Request) {
  return withUser(async ({supabase}) => {
    const {provider,key} = await readJson<{provider:Provider;key:string}>(req)
    if (!['gemini','openai','anthropic'].includes(provider) || typeof key !== 'string' || !key.trim() || key.length > 4096) return apiError('Choose a provider and enter its API key.')
    const {error} = await supabase.from('platform_ai').upsert({id:1,provider,encrypted_key:seal(provider,key.trim())})
    if (error) return apiError('Could not save settings. Apply the updated platform AI migration (28_platform_ai.sql).',503)
    return json({ok:true})
  })
}
