import { albumId, artistId } from './stats'
import {
  disconnectSpotify,
  getArtist,
  getOEmbedThumbnail,
  getTrack,
  handleSpotifyCallback,
  hasSpotifyToken,
  readStored,
  removeStored,
  searchAlbums,
  searchArtists,
  SpotifyError,
  spotifyIdFromUri,
  startSpotifyLogin,
  takeAuthError,
  writeStored,
  type SpotifyArtist,
  type SpotifyImage,
  type SpotifyTrack,
} from './spotify'
import type { Play } from './types'

export type ArtworkKind = 'artist' | 'album'

export interface Artwork {
  image: string
  link: string
}

export interface ArtworkRequest {
  kind: ArtworkKind
  id: string
  name: string
  subtitle: string
  trackId: string | null
}

interface CacheEntry {
  artwork: Artwork | null
  expires: number
}

const ENABLED_KEY = 'years-in-music:artwork-enabled'
const CACHE_KEY = 'years-in-music:artwork-cache'
const DAY = 24 * 60 * 60 * 1000
const MAX_CACHE = 400
const MAX_CONCURRENT = 4

export const artworkKey = (kind: ArtworkKind, id: string) => `${kind}:${id}`

/** Picks one Spotify track ID for each artist and album, used to look up their artwork. */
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

function safeImage(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

export function pickImage(images: SpotifyImage[] | undefined): string | null {
  const usable = (images ?? []).filter((image) => safeImage(image.url))
  if (usable.length === 0) return null
  const sorted = [...usable].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
  return (sorted.find((image) => (image.width ?? 0) >= 120) ?? sorted[sorted.length - 1]).url
}

const normalize = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase()

function findArtist(artists: SpotifyArtist[] | undefined, name: string) {
  return artists?.find((artist) => artist?.id && normalize(artist.name) === normalize(name))
}

function toArtwork(image: string | null, type: string, id: string): Artwork | null {
  return image ? { image, link: `https://open.spotify.com/${type}/${encodeURIComponent(id)}` } : null
}

const trackCache = new Map<string, Promise<SpotifyTrack | null>>()

function sharedTrack(id: string) {
  let pending = trackCache.get(id)
  if (!pending) {
    pending = getTrack(id).catch((error) => {
      trackCache.delete(id)
      throw error
    })
    trackCache.set(id, pending)
  }
  return pending
}

export async function lookupArtwork(request: ArtworkRequest, connected: boolean): Promise<Artwork | null> {
  const { kind, name, subtitle, trackId } = request

  if (kind === 'album') {
    if (connected) {
      const album = trackId ? (await sharedTrack(trackId))?.album : undefined
      if (album?.id) return toArtwork(pickImage(album.images), 'album', album.id)
      const match = (await searchAlbums(name, subtitle)).find(
        (item) => item?.id && normalize(item.name) === normalize(name) && findArtist(item.artists, subtitle),
      )
      return match ? toArtwork(pickImage(match.images), 'album', match.id) : null
    }
    if (!trackId) return null
    return toArtwork(safeImage(await getOEmbedThumbnail(trackId)), 'track', trackId)
  }

  if (!connected || name === 'Unknown artist') return null
  if (trackId) {
    const track = await sharedTrack(trackId)
    const match = findArtist(track?.album?.artists, name) ?? findArtist(track?.artists, name)
    if (match) {
      const artist = await getArtist(match.id)
      if (artist) return toArtwork(pickImage(artist.images), 'artist', artist.id)
    }
  }
  const match = findArtist(await searchArtists(name), name)
  return match ? toArtwork(pickImage(match.images), 'artist', match.id) : null
}

export interface ArtworkState {
  enabled: boolean
  connected: boolean
  connecting: boolean
  error: string | null
  images: ReadonlyMap<string, Artwork | null>
}

let cache: Record<string, CacheEntry> = {}
let state: ArtworkState = { enabled: false, connected: false, connecting: false, error: null, images: new Map() }
let started = false
let generation = 0
let active = 0
let pausedUntil = 0
const queue: { key: string; request: ArtworkRequest }[] = []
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
  requested.clear()
  trackCache.clear()
  pausedUntil = 0
}

function loadCache() {
  const stored = readStored<Record<string, CacheEntry>>('local', CACHE_KEY) ?? {}
  const now = Date.now()
  cache = {}
  const images = new Map<string, Artwork | null>()
  for (const [key, entry] of Object.entries(stored)) {
    if (!entry || entry.expires < now) continue
    cache[key] = entry
    images.set(key, entry.artwork)
  }
  return images
}

function remember(key: string, artwork: Artwork | null) {
  cache[key] = { artwork, expires: Date.now() + (artwork ? 7 : 1) * DAY }
  const keys = Object.keys(cache)
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_CACHE))) delete cache[old]
  writeStored('local', CACHE_KEY, cache)
  update({ images: new Map(state.images).set(key, artwork) })
}

function setEnabled(enabled: boolean) {
  if (enabled) writeStored('local', ENABLED_KEY, true)
  else removeStored('local', ENABLED_KEY)
}

function start() {
  if (started || typeof window === 'undefined') return
  started = true
  const params = new URLSearchParams(window.location.search)
  const returning = params.has('code') || params.has('error')
  state = {
    enabled: readStored<boolean>('local', ENABLED_KEY) === true,
    connected: hasSpotifyToken(),
    connecting: returning,
    error: null,
    images: loadCache(),
  }
  // The Back button can restore this page from Spotify's sign-in screen.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && state.connecting) update({ connecting: false })
  })
  if (!returning) return
  void handleSpotifyCallback().then((ok) => {
    if (ok) {
      setEnabled(true)
      resetQueue()
    }
    update({
      connecting: false,
      connected: hasSpotifyToken(),
      enabled: state.enabled || ok,
      error: takeAuthError(),
    })
  })
}

function handleFailure(error: unknown, usedApi: boolean) {
  if (!(error instanceof SpotifyError)) return
  if (error.status === 429) {
    pausedUntil = Date.now() + Math.min(error.retryAfterMs, 5 * 60_000)
    queue.length = 0
    requested.clear()
    update({ error: 'Spotify is limiting requests right now. Some images will load later.' })
  } else if (usedApi && error.status === 403) {
    queue.length = 0
    requested.clear()
    disconnectSpotify()
    update({
      connected: false,
      error:
        'Spotify refused access for this account. The owner of the Spotify developer app needs to add it to the app’s allowed users.',
    })
  } else if (usedApi && error.status === 401) {
    queue.length = 0
    requested.clear()
    update({ connected: false, error: 'Your Spotify connection expired. Connect again to load artist photos.' })
  }
}

function pump() {
  while (active < MAX_CONCURRENT && queue.length > 0) {
    const job = queue.shift()!
    const jobGeneration = generation
    const usedApi = state.connected
    active += 1
    lookupArtwork(job.request, usedApi)
      .then((artwork) => {
        if (jobGeneration === generation) remember(job.key, artwork)
      })
      .catch((error) => {
        if (jobGeneration === generation) handleFailure(error, usedApi)
      })
      .finally(() => {
        active -= 1
        pump()
      })
  }
}

export function requestArtwork(requests: ArtworkRequest[]) {
  start()
  if (!state.enabled || state.connecting || Date.now() < pausedUntil) return
  for (const request of requests) {
    const key = artworkKey(request.kind, request.id)
    if (state.images.has(key) || requested.has(key)) continue
    if (!state.connected && (request.kind === 'artist' || !request.trackId)) continue
    requested.add(key)
    queue.push({ key, request })
  }
  pump()
}

export function enableArtwork() {
  setEnabled(true)
  resetQueue()
  update({ enabled: true, error: null })
}

export async function connectArtwork(clientId: string) {
  update({ connecting: true, error: null })
  try {
    await startSpotifyLogin(clientId)
  } catch (error) {
    update({ connecting: false, error: error instanceof Error ? error.message : 'Could not open Spotify.' })
  }
}

export function disableArtwork() {
  resetQueue()
  disconnectSpotify()
  setEnabled(false)
  cache = {}
  removeStored('local', CACHE_KEY)
  update({ enabled: false, connected: false, connecting: false, error: null, images: new Map() })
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
