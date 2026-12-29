import { getOEmbedThumbnail, SpotifyError, spotifyIdFromUri } from './spotify'
import { albumId, artistId } from './stats'
import type { Play } from './types'
import { findArtistPhotos, type PhotoCredit, type WikimediaPhoto } from './wikimedia'

export type ArtworkKind = 'artist' | 'album'

export interface Artwork {
  image: string
  link: string
  /** Present for Wikimedia photos. Artwork without it is a Spotify album cover. */
  credit?: PhotoCredit
}

export interface ArtworkRequest {
  kind: ArtworkKind
  id: string
  name: string
  trackId: string | null
}

interface CacheEntry {
  artwork: Artwork | null
  expires: number
}

// A new key, because turning images on now also contacts Wikimedia.
const ENABLED_KEY = 'years-in-music:images-enabled'
const CACHE_KEY = 'years-in-music:images-cache'
const DAY = 24 * 60 * 60 * 1000
const MAX_CACHE = 400
const MAX_CONCURRENT = 4
const NO_PHOTO = new Set(['unknown artist', 'various artists'])

export const artworkKey = (kind: ArtworkKind, id: string) => `${kind}:${id}`

function readStored<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeStored(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be full or blocked. Images still work for this page view.
  }
}

function clearOldSpotifyLogin() {
  try {
    for (const key of ['artwork-enabled', 'artwork-cache', 'spotify-client']) {
      window.localStorage.removeItem(`years-in-music:${key}`)
    }
    for (const key of ['spotify-token', 'spotify-pending', 'spotify-error']) {
      window.sessionStorage.removeItem(`years-in-music:${key}`)
    }
  } catch {
    // Nothing to remove when storage is blocked.
  }
}

/** Picks one Spotify track ID for each artist and album, used to look up a cover. */
export function indexTrackIds(plays: Play[]): Map<string, string> {
  const index = new Map<string, string>()
  for (const play of plays) {
    const trackId = spotifyIdFromUri(play.trackUri)
    if (!trackId) continue
    const artistKey = artworkKey('artist', artistId(play.artistName))
    if (!index.has(artistKey)) index.set(artistKey, trackId)
    if (play.albumName) {
      const albumKey = artworkKey('album', albumId(play))
      if (!index.has(albumKey)) index.set(albumKey, trackId)
    }
  }
  return index
}

const covers = new Map<string, Promise<Artwork | null>>()

function findCover(trackId: string | null): Promise<Artwork | null> {
  if (!trackId) return Promise.resolve(null)
  let pending = covers.get(trackId)
  if (!pending) {
    pending = getOEmbedThumbnail(trackId)
      .then((image) => (image ? { image, link: `https://open.spotify.com/track/${trackId}` } : null))
      .catch((error) => {
        covers.delete(trackId)
        throw error
      })
    covers.set(trackId, pending)
  }
  return pending
}

export interface ArtworkState {
  enabled: boolean
  error: string | null
  images: ReadonlyMap<string, Artwork | null>
}

interface Job {
  request: ArtworkRequest
  persist: boolean
}

let cache: Record<string, CacheEntry> = {}
let state: ArtworkState = { enabled: false, error: null, images: new Map() }
let started = false
let generation = 0
let active = 0
let pausedUntil = 0
const queue: Job[] = []
let pendingArtists: ArtworkRequest[] = []
// Keys attempted in this generation, so a failed lookup is not retried in a loop.
const requested = new Set<string>()
const listeners = new Set<() => void>()

function update(next: Partial<ArtworkState>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

function resetQueue() {
  generation += 1
  queue.length = 0
  pendingArtists = []
  requested.clear()
  covers.clear()
  pausedUntil = 0
}

function start() {
  if (started || typeof window === 'undefined') return
  started = true
  clearOldSpotifyLogin()
  const enabled = readStored<boolean>(ENABLED_KEY) === true
  const stored = enabled ? (readStored<Record<string, CacheEntry>>(CACHE_KEY) ?? {}) : {}
  const now = Date.now()
  const images = new Map<string, Artwork | null>()
  for (const [key, entry] of Object.entries(stored)) {
    if (!entry || entry.expires < now) continue
    cache[key] = entry
    images.set(key, entry.artwork)
  }
  state = { enabled, error: null, images }
}

function remember(entries: [string, Artwork | null][], persist = true) {
  if (entries.length === 0) return
  const images = new Map(state.images)
  for (const [key, artwork] of entries) {
    images.set(key, artwork)
    if (persist) cache[key] = { artwork, expires: Date.now() + (artwork ? 7 : 1) * DAY }
  }
  if (persist) {
    const keys = Object.keys(cache)
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_CACHE))) delete cache[old]
    writeStored(CACHE_KEY, cache)
  }
  update({ images })
}

const keyOf = (request: ArtworkRequest) => artworkKey(request.kind, request.id)

function pump() {
  while (active < MAX_CONCURRENT && queue.length > 0) {
    const { request, persist } = queue.shift()!
    const jobGeneration = generation
    active += 1
    findCover(request.trackId)
      .then((artwork) => {
        if (jobGeneration === generation) remember([[keyOf(request), artwork]], persist)
      })
      .catch((error) => {
        if (jobGeneration !== generation || !(error instanceof SpotifyError) || error.status !== 429) return
        pausedUntil = Date.now() + error.retryAfterMs
        queue.length = 0
        requested.clear()
        update({ error: 'Spotify is limiting requests right now. Some images will load later.' })
      })
      .finally(() => {
        active -= 1
        pump()
      })
  }
}

async function loadArtists() {
  const batch = pendingArtists
  pendingArtists = []
  if (batch.length === 0) return
  const batchGeneration = generation
  const names = batch.map((request) => request.name).filter((name) => !NO_PHOTO.has(name.toLowerCase()))

  let photos = new Map<string, WikimediaPhoto>()
  let persist = true
  try {
    photos = await findArtistPhotos(names)
  } catch {
    // Use covers for now and try Wikimedia again on a later visit.
    persist = false
  }
  if (batchGeneration !== generation) return

  const found: [string, Artwork][] = []
  for (const request of batch) {
    const photo = photos.get(request.name)
    if (photo) found.push([keyOf(request), photo])
    else queue.push({ request, persist })
  }
  remember(found)
  pump()
}

export function requestArtwork(requests: ArtworkRequest[]) {
  start()
  if (!state.enabled || Date.now() < pausedUntil) return
  for (const request of requests) {
    const key = keyOf(request)
    if (state.images.has(key) || requested.has(key)) continue
    if (request.kind === 'album') {
      if (!request.trackId) continue
      queue.push({ request, persist: true })
    } else {
      // Gather requests from every list on the page into one Wikimedia lookup.
      if (pendingArtists.length === 0) setTimeout(() => void loadArtists(), 0)
      pendingArtists.push(request)
    }
    requested.add(key)
  }
  pump()
}

export function enableArtwork() {
  writeStored(ENABLED_KEY, true)
  resetQueue()
  update({ enabled: true, error: null })
}

export function disableArtwork() {
  resetQueue()
  cache = {}
  writeStored(ENABLED_KEY, null)
  writeStored(CACHE_KEY, null)
  update({ enabled: false, error: null, images: new Map() })
}

export function subscribeArtwork(listener: () => void) {
  start()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getArtworkState() {
  start()
  return state
}
