const SPARQL_URL = 'https://query.wikidata.org/sparql'
const COMMONS_URL = 'https://commons.wikimedia.org/w/api.php'
const TIMEOUT_MS = 12_000
const BATCH_SIZE = 25

export interface PhotoCredit {
  author: string
  license: string
  licenseUrl: string | null
}

export interface WikimediaPhoto {
  image: string
  link: string
  credit: PhotoCredit
}

interface Candidate {
  item: string
  links: number
  primary: boolean
  file: string | null
}

type Binding = Partial<Record<'name' | 'item' | 'image' | 'links' | 'primary', { value: string }>>

interface CommonsPage {
  title: string
  imageinfo?: {
    thumburl?: string
    url?: string
    descriptionurl?: string
    extmetadata?: Record<string, { value?: unknown } | undefined>
  }[]
}

interface CommonsResponse {
  error?: unknown
  query?: { pages?: CommonsPage[]; normalized?: { from: string; to: string }[] }
}

const key = (name: string) => name.normalize('NFC').trim().toLowerCase()

function languagesFor(name: string): string[] {
  const languages = ['en', 'mul']
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name)) languages.push('ja')
  else if (/\p{Script=Hangul}/u.test(name)) languages.push('ko')
  else if (/\p{Script=Han}/u.test(name)) languages.push('ja', 'zh')
  else if (/\p{Script=Cyrillic}/u.test(name)) languages.push('ru', 'uk')
  else if (/\p{Script=Arabic}/u.test(name)) languages.push('ar', 'fa')
  else if (/\p{Script=Hebrew}/u.test(name)) languages.push('he')
  else if (/\p{Script=Greek}/u.test(name)) languages.push('el')
  else if (/\p{Script=Thai}/u.test(name)) languages.push('th')
  else if (/\p{Script=Devanagari}/u.test(name)) languages.push('hi')
  return languages
}

function spellings(name: string): string[] {
  const clean = name.normalize('NFC').trim()
  const variants = new Set([clean])
  // Wikidata matches labels exactly, so also try title case for names like "alt-j" or "MGMT".
  if (clean === clean.toLowerCase() || clean === clean.toUpperCase()) {
    variants.add(clean.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, space, letter) => space + letter.toUpperCase()))
  }
  return [...variants]
}

const usable = (name: string) => name.trim().length > 0 && name.length <= 150 && !/\p{Cc}/u.test(name)

export function buildArtistQuery(names: string[]): string {
  const literals = new Set<string>()
  for (const name of names.filter(usable)) {
    for (const spelling of spellings(name)) {
      for (const language of languagesFor(spelling)) literals.add(`${JSON.stringify(spelling)}@${language}`)
    }
  }
  // P1902 is the Spotify artist ID, which limits matches to musicians. P18 is the image.
  return `SELECT DISTINCT ?name ?item ?image ?links ?primary WHERE {
  VALUES ?name { ${[...literals].join(' ')} }
  ?item rdfs:label|skos:altLabel ?name .
  ?item wdt:P1902 ?spotify .
  ?item wikibase:sitelinks ?links .
  OPTIONAL { ?item wdt:P18 ?image }
  BIND(EXISTS { ?item rdfs:label ?name } AS ?primary)
}`
}

function fileFromIri(iri: string | undefined): string | null {
  const encoded = iri?.split('/Special:FilePath/')[1]
  if (!encoded) return null
  try {
    return decodeURIComponent(encoded)
  } catch {
    return null
  }
}

/** Chooses one Wikidata item per name, or none when two artists are similarly well known. */
export function chooseFiles(bindings: Binding[]): Map<string, string> {
  const byName = new Map<string, Map<string, Candidate>>()
  for (const row of bindings) {
    if (!row.name || !row.item) continue
    const name = key(row.name.value)
    const candidates = byName.get(name) ?? new Map<string, Candidate>()
    byName.set(name, candidates)
    const file = fileFromIri(row.image?.value)
    const primary = row.primary?.value === 'true'
    const existing = candidates.get(row.item.value)
    if (existing) {
      existing.primary ||= primary
      if (file && (!existing.file || file < existing.file)) existing.file = file
    } else {
      candidates.set(row.item.value, { item: row.item.value, links: Number(row.links?.value) || 0, primary, file })
    }
  }

  const chosen = new Map<string, string>()
  for (const [name, candidates] of byName) {
    const score = (c: Candidate) => (c.primary ? c.links + 1 : (c.links + 1) / 2)
    const [best, next] = [...candidates.values()].sort((a, b) => score(b) - score(a))
    if (next && score(best) < score(next) * 2) continue
    if (best.file) chosen.set(name, best.file)
  }
  return chosen
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<span[^>]*display:\s*none[^>]*>[\s\S]*?<\/span>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (!entity.startsWith('#')) return ENTITIES[entity.toLowerCase()] ?? match
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' '
    })
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .trim()
}

function httpsUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value)
    if (url.protocol === 'http:') url.protocol = 'https:'
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function toPhoto(page: CommonsPage): WikimediaPhoto | null {
  const info = page.imageinfo?.[0]
  const image = httpsUrl(info?.thumburl ?? info?.url)
  const link = httpsUrl(info?.descriptionurl)
  if (!info || !image || !link) return null
  const meta = (field: string) => {
    const value = info.extmetadata?.[field]?.value
    return typeof value === 'string' ? htmlToText(value) : ''
  }
  const license = meta('LicenseShortName')
  const author = meta('Attribution') || meta('Artist')
  // Only show photos that can be credited properly.
  if (!license || (!author && meta('AttributionRequired') !== 'false')) return null

  const clean = new URL(image)
  for (const param of [...clean.searchParams.keys()]) if (param.startsWith('utm_')) clean.searchParams.delete(param)
  return {
    image: clean.href,
    link,
    credit: { author, license, licenseUrl: httpsUrl(meta('LicenseUrl')) },
  }
}

async function post<T>(url: string, params: Record<string, string>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    body: new URLSearchParams(params),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Wikimedia returned ${response.status}.`)
  return (await response.json()) as T
}

async function lookupBatch(names: string[], found: Map<string, WikimediaPhoto>) {
  const result = await post<{ results?: { bindings?: Binding[] } }>(SPARQL_URL, {
    query: buildArtistQuery(names),
    format: 'json',
  })
  const files = chooseFiles(result.results?.bindings ?? [])
  if (files.size === 0) return

  const commons = await post<CommonsResponse>(COMMONS_URL, {
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '120',
    iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl|AttributionRequired',
    titles: [...new Set(files.values())].map((file) => `File:${file}`).join('|'),
  })
  if (commons.error) throw new Error('Wikimedia Commons could not load photo details.')

  const renamed = new Map((commons.query?.normalized ?? []).map(({ from, to }) => [from, to]))
  const photos = new Map((commons.query?.pages ?? []).map((page) => [page.title, toPhoto(page)]))
  for (const name of names) {
    const file = files.get(key(name))
    if (!file) continue
    const title = `File:${file}`
    const photo = photos.get(renamed.get(title) ?? title)
    if (photo) found.set(name, photo)
  }
}

/** Looks up freely licensed artist photos. Names without a confident match are left out. */
export async function findArtistPhotos(names: string[]): Promise<Map<string, WikimediaPhoto>> {
  const found = new Map<string, WikimediaPhoto>()
  const list = [...new Set(names)].filter(usable)
  for (let i = 0; i < list.length; i += BATCH_SIZE) await lookupBatch(list.slice(i, i + BATCH_SIZE), found)
  return found
}
