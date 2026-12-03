import { readFile } from 'node:fs/promises'

const REPO = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main'
const LICENSE_URL = 'https://github.com/yuhonas/free-exercise-db#license'
const REPDB_REPO = 'https://raw.githubusercontent.com/RepDB/exercise-dataset/main'
const REPDB_CREDIT = 'https://repdb.co/'

function loadEnv(text) {
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (!match || process.env[match[1]]) continue
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

const env = await readFile('.env.local', 'utf8').catch(() => '')
loadEnv(env)
const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!baseUrl || !key) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local to import media.')
  process.exit(1)
}

const headers = { apikey: key, 'Content-Type': 'application/json' }
// New Supabase secret keys are exchanged by the API gateway. Sending one as a
// JWT bearer token produces 403; legacy service_role keys are already JWTs.
if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`
const response = await fetch(`${baseUrl}/rest/v1/exercise_catalog?select=id,name,image_url,video_url&limit=2000`, { headers })
if (!response.ok) throw new Error(`Could not read exercise catalog (${response.status}): ${await response.text()}`)
const catalog = await response.json()
const sourceResponse = await fetch(`${REPO}/dist/exercises.json`)
if (!sourceResponse.ok) throw new Error(`Could not download public exercise references (${sourceResponse.status}).`)
const sourceExercises = await sourceResponse.json()
const repDbResponse = await fetch('https://exercise-dataset.com/exercises.json')
if (!repDbResponse.ok) throw new Error(`Could not download illustrated exercise references (${repDbResponse.status}).`)
const repDbPayload = await repDbResponse.json()
const wgerResponse = await fetch('https://wger.de/api/v2/exerciseinfo/?language=2&limit=1000')
if (!wgerResponse.ok) throw new Error(`Could not download wger exercise references (${wgerResponse.status}).`)
const wgerPayload = await wgerResponse.json()

const keyFor = (name) => name.toLocaleLowerCase('en').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
const sourceByName = new Map()
const ambiguousSourceNames = new Set()
for (const item of sourceExercises) {
  const key = keyFor(item.name)
  if (!item.images?.length) continue
  if (sourceByName.has(key)) ambiguousSourceNames.add(key)
  else sourceByName.set(key, item)
}
const repDbByName = new Map()
const ambiguousRepDbNames = new Set()
for (const item of repDbPayload.exercises ?? []) {
  const key = keyFor(item.name_en ?? '')
  const imagePath = item.images?.flat?.start ?? item.images?.flat?.main
  if (!key || !imagePath) continue
  if (repDbByName.has(key)) ambiguousRepDbNames.add(key)
  else repDbByName.set(key, { imagePath })
}
const wgerByName = new Map()
const ambiguousWgerNames = new Set()
const wgerLicenses = {
  1: 'CC-BY-SA 3.0',
  2: 'CC-BY-SA 4.0',
  3: 'CC0 1.0',
  4: 'CC-BY 4.0',
}
for (const item of wgerPayload.results ?? []) {
  const translation = item.translations?.find((entry) => entry.language === 2)
  const key = keyFor(translation?.name ?? '')
  if (!key) continue
  if (wgerByName.has(key)) ambiguousWgerNames.add(key)
  else wgerByName.set(key, item)
}

const updates = []
let alreadyCovered = 0
let unmatched = 0
let ambiguous = 0
let addedWgerVideos = 0
for (const exercise of catalog) {
  const nameKey = keyFor(exercise.name)
  let added = false
  const wgerMatches = wgerByName.get(nameKey)
  if (!exercise.image_url && !ambiguousWgerNames.has(nameKey) && wgerMatches) {
    const image = wgerMatches.images?.find((asset) => asset.is_main) ?? wgerMatches.images?.[0]
    const video = wgerMatches.videos?.find((asset) => asset.is_main) ?? wgerMatches.videos?.[0]
    const imageLicense = image && wgerLicenses[image.license]
    const videoLicense = video && wgerLicenses[video.license]
    const imageHasAttribution = imageLicense === 'CC0 1.0' || Boolean(image?.license_author?.trim())
    const videoHasAttribution = videoLicense === 'CC0 1.0' || Boolean(video?.license_author?.trim())
    const safeImage = image && imageLicense && imageLicense !== 'ODbL' && imageHasAttribution
    const safeVideo = video && videoLicense && videoLicense !== 'ODbL' && videoHasAttribution
    if (safeImage || (!exercise.video_url && safeVideo)) {
      const sourceUrl = `https://wger.de/api/v2/exerciseinfo/${wgerMatches.id}/`
      const attributions = [
        safeImage ? `image ${imageLicense}${image.license_author ? ` by ${image.license_author}` : ''}` : null,
        !exercise.video_url && safeVideo ? `video ${videoLicense}${video.license_author ? ` by ${video.license_author}` : ''}` : null,
      ].filter(Boolean)
      const update = { id: exercise.id, media_source_url: sourceUrl, media_license: attributions.join('; ') }
      if (safeImage) {
        update.image_url = image.image
      }
      if (!exercise.video_url && safeVideo) {
        update.video_url = video.video
        addedWgerVideos++
      }
      updates.push(update)
      added = true
    }
  }
  if (added) continue
  if (exercise.image_url && exercise.video_url) { alreadyCovered++; continue }
  if (exercise.image_url) { alreadyCovered++; continue }
  if (ambiguousSourceNames.has(nameKey)) { ambiguous++; continue }
  const source = sourceByName.get(nameKey)
  if (source) {
    updates.push({
      id: exercise.id,
      image_url: `${REPO}/exercises/${source.images[0].split('/').map(encodeURIComponent).join('/')}`,
      media_source_url: LICENSE_URL,
      media_license: 'Unlicense / public domain',
    })
    continue
  }
  if (ambiguousRepDbNames.has(nameKey)) { ambiguous++; continue }
  const illustrated = repDbByName.get(nameKey)
  if (!illustrated) { unmatched++; continue }
  updates.push({
    id: exercise.id,
    image_url: `${REPDB_REPO}/${illustrated.imagePath.split('/').map(encodeURIComponent).join('/')}`,
    media_source_url: REPDB_CREDIT,
    media_license: 'RepDB free tier · attribution required',
  })
}

console.log(`Exact matches: ${updates.length}; already had an image: ${alreadyCovered}; unmatched: ${unmatched}; ambiguous skipped: ${ambiguous}; wger videos matched: ${addedWgerVideos}.`)
if (!process.argv.includes('--apply')) {
  console.log('Dry run only. Re-run with --apply to write exact matches to the shared exercise catalog.')
  process.exit(0)
}

let written = 0
for (let i = 0; i < updates.length; i += 20) {
  const chunk = updates.slice(i, i + 20)
  const results = await Promise.all(chunk.map(async ({ id, ...asset }) => {
    const result = await fetch(`${baseUrl}/rest/v1/exercise_catalog?id=eq.${encodeURIComponent(id)}&image_url=is.null`, {
      method: 'PATCH', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(asset),
    })
    if (!result.ok) throw new Error(`Catalog write failed (${result.status}); ${written} rows completed.`)
    return 1
  }))
  written += results.length
}
console.log(`Imported ${written} exercise image references.`)
