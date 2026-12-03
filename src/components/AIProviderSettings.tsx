'use client'
import { useEffect, useState } from 'react'

export function AIProviderSettings() {
  const [ready,setReady] = useState(false)
  const [canSave,setCanSave] = useState(false)
  const [provider,setProvider] = useState('gemini')
  const [key,setKey] = useState('')
  const [message,setMessage] = useState('Checking access…')
  const [busy,setBusy] = useState(false)
  useEffect(() => {
    let active = true
    fetch('/api/settings/ai',{cache:'no-store'}).then(async r => {
      if (!active) return
      if (r.status === 401) {
        setMessage('Sign in to manage the workout coach.')
        return
      }
      const data = await r.json()
      if (!active) return
      if (r.ok) {
        setReady(true)
        setCanSave(data.canSave === true)
        setProvider(data.provider)
        setMessage(data.canSave ? (data.configured ? 'Active provider: ' + data.provider : 'No key configured.') : 'To enable key changes, set AI_SETTINGS_ENCRYPTION_KEY on the server to the value from .env.local and redeploy.')
      } else setMessage(data.error || 'Settings unavailable.')
    }).catch(() => { if (active) setMessage('Could not load provider settings. Refresh to try again.') })
    return () => { active = false }
  },[])
  if (!ready) return <section className="my-4 space-y-2 rounded-xl border border-line bg-ink-800 p-4">
    <h2 className="font-semibold">Workout coach provider</h2>
    <p role="status" className="text-sm text-muted">{message}</p>
  </section>
  return <form className="my-4 space-y-3 rounded-xl border border-line bg-ink-800 p-4" onSubmit={async event => {
    event.preventDefault()
    setBusy(true)
    try {
      const r = await fetch('/api/settings/ai',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider,key})})
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Save failed.')
      setKey('')
      setMessage('Active provider: ' + provider)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Save failed.') }
    finally { setBusy(false) }
  }}>
    <h2 className="font-semibold">Workout coach provider</h2>
    <label className="block text-sm">Platform provider
      <select disabled={busy || !canSave} className="ml-2 rounded bg-ink-700 p-2" value={provider} onChange={e=>{setProvider(e.target.value);setKey('')}}>
        <option value="gemini">Google Gemini</option><option value="openai">OpenAI GPT</option><option value="anthropic">Anthropic Claude</option>
      </select>
    </label>
    <label className="block text-sm">Provider API key
      <input required disabled={busy || !canSave} type="password" autoComplete="off" className="mt-1 block w-full rounded bg-ink-700 p-2" value={key} onChange={e=>setKey(e.target.value)} />
    </label>
    <button disabled={busy || !canSave || !key.trim()} className="rounded bg-lime px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">{busy ? 'Saving...' : 'Activate for all workouts'}</button>
    <p role="status" className="text-xs text-muted">{message}</p>
  </form>
}
