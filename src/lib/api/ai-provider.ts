import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

export type Provider = 'gemini' | 'openai' | 'anthropic'
export function canEncrypt() {
  return Buffer.from(process.env.AI_SETTINGS_ENCRYPTION_KEY ?? '', 'base64').length === 32
}
function secret() {
  const key = Buffer.from(process.env.AI_SETTINGS_ENCRYPTION_KEY ?? '', 'base64')
  if (key.length !== 32) throw new Error('This deployment needs its server encryption key before it can use or save coach credentials. Contact the site owner.')
  return key
}
export function seal(provider: Provider, key: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secret(), iv)
  cipher.setAAD(Buffer.from(provider))
  const data = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}
export async function config(db: SupabaseClient): Promise<{provider: Provider; key: string}> {
  const { data, error } = await db.from('platform_ai').select('provider,encrypted_key').eq('id', 1).maybeSingle()
  if (error && !['PGRST205','42P01'].includes(error.code)) throw new Error('Could not load AI provider settings.')
  if (!data) return { provider: 'gemini', key: process.env.GEMINI_API_KEY ?? '' }
  const buf = Buffer.from(data.encrypted_key, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', secret(), buf.subarray(0,12))
  decipher.setAAD(Buffer.from(data.provider))
  decipher.setAuthTag(buf.subarray(12,28))
  return { provider: data.provider, key: Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8') }
}
export async function review(provider: Provider, key: string, prompt: string, images: string[]) {
  let url: string, headers: Record<string,string>, body: object
  if (provider === 'openai') {
    url = 'https://api.openai.com/v1/chat/completions'
    headers = { Authorization: 'Bearer ' + key }
    body = { model: 'gpt-4o-mini', response_format: {type:'json_object'}, messages: [{role:'user',content:[
      {type:'text',text:prompt}, ...images.map(image => ({type:'image_url',image_url:{url:'data:image/jpeg;base64,' + image}}))
    ]}] }
  } else if (provider === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages'
    headers = {'x-api-key':key,'anthropic-version':'2023-06-01'}
    body = {model:'claude-haiku-4-5',max_tokens:350,messages:[{role:'user',content:[
      ...images.map(data => ({type:'image',source:{type:'base64',media_type:'image/jpeg',data}})), {type:'text',text:prompt}
    ]}]}
  } else {
    url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
    headers = {'x-goog-api-key':key}
    body = {contents:[{parts:[{text:prompt}, ...images.map(data => ({inline_data:{mime_type:'image/jpeg',data}}))]}],generationConfig:{temperature:0.2,responseMimeType:'application/json'}}
  }
  const response = await fetch(url,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)})
  if (response.status === 429) {
    const header = response.headers.get('retry-after')?.trim()
    const seconds = header && /^\d+(?:\.\d+)?$/.test(header) ? Number(header) : header ? (Date.parse(header)-Date.now())/1000 : 0
    const payload = await response.json().catch(() => null)
    const details = payload?.error?.details
    const hint = Array.isArray(details) ? details.find(d => typeof d?.retryDelay === 'string')?.retryDelay : ''
    const delay = typeof hint === 'string' && /^\d+(?:\.\d+)?s$/.test(hint) ? parseFloat(hint) : 0
    return {status:429, text:'', retryAfter: Math.ceil(Math.max(Number.isFinite(seconds) ? Number(seconds) : 0, delay, 1))}
  }
  if (!response.ok) return { status: response.status, text: '' }
  const result = await response.json()
  const blocks = provider === 'anthropic' ? result.content : result.candidates?.[0]?.content?.parts
  const text = provider === 'openai' ? result.choices?.[0]?.message?.content : blocks?.map((p:{text?:string})=>p.text ?? '').join('')
  return { status:200, text: typeof text === 'string' ? text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'') : '' }
}
