const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize'
const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API_URL = 'https://api.spotify.com/v1'

const PENDING_KEY = 'years-in-music:spotify-pending'
const TOKEN_KEY = 'years-in-music:spotify-token'
const CLIENT_KEY = 'years-in-music:spotify-client'
const AUTH_ERROR_KEY = 'years-in-music:spotify-error'

export const configuredClientId: string = (import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? '').trim()

interface PendingAuth {
  verifier: string
  state: string
  clientId: string
  redirectUri: string
  returnHash: string
}

interface StoredToken {
  accessToken: string
  refreshToken: string | null
  expiresAt: number
  clientId: string
}

interface TokenResponse {
  access_token: string
  expires_in: number
  refresh_token?: string
}

export interface SpotifyImage {
  url: string
  width: number | null
}

export interface SpotifyArtist {
  id: string
  name: string
  images?: SpotifyImage[]
}

export interface SpotifyAlbum {
  id: string
  name: string
  images?: SpotifyImage[]
  artists?: SpotifyArtist[]
}

export interface SpotifyTrack {
  id: string
  name: string
  artists?: SpotifyArtist[]
  album?: SpotifyAlbum
}

export class SpotifyError extends Error {
  status: number
  retryAfterMs: number

  constructor(status: number, message: string, retryAfterMs = 0) {
    super(message)
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

function storage(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function readStored<T>(kind: 'local' | 'session', key: string): T | null {
  try {
    const raw = storage(kind)?.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeStored(kind: 'local' | 'session', key: string, value: unknown) {
  try {
    storage(kind)?.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be full or blocked. The feature still works for this page view.
  }
}

export function removeStored(kind: 'local' | 'session', key: string) {
  try {
    storage(kind)?.removeItem(key)
  } catch {
    // Nothing to remove when storage is blocked.
  }
}

export function isValidClientId(value: string): boolean {
  return /^[0-9a-f]{32}$/i.test(value)
}

export function spotifyIdFromUri(uri: string | null | undefined): string | null {
  const match = uri?.match(/^spotify:track:([0-9A-Za-z]{22})$/)
  return match ? match[1] : null
}

export function getClientId(): string {
  return configuredClientId || readStored<string>('local', CLIENT_KEY) || ''
}

export function saveClientId(clientId: string) {
  if (clientId) writeStored('local', CLIENT_KEY, clientId)
  else removeStored('local', CLIENT_KEY)
}

export function redirectUri(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function randomString(length: number): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(length)))
}

export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

export async function startSpotifyLogin(clientId: string) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Connecting to Spotify needs a secure (https) connection.')
  }
  const pending: PendingAuth = {
    verifier: randomString(64),
    state: randomString(16),
    clientId,
    redirectUri: redirectUri(),
    returnHash: window.location.hash,
  }
  writeStored('session', PENDING_KEY, pending)

  // No scopes: only public catalog data is needed for artwork.
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: pending.redirectUri,
    state: pending.state,
    code_challenge_method: 'S256',
    code_challenge: await codeChallenge(pending.verifier),
  })
  window.location.assign(`${AUTHORIZE_URL}?${params}`)
}

async function requestToken(body: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  })
  if (!response.ok) throw new SpotifyError(response.status, 'Spotify did not accept the sign-in.')
  return (await response.json()) as TokenResponse
}

function storeToken(data: TokenResponse, clientId: string, previousRefresh: string | null): StoredToken {
  const token: StoredToken = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? previousRefresh,
    expiresAt: Date.now() + data.expires_in * 1000,
    clientId,
  }
  writeStored('session', TOKEN_KEY, token)
  return token
}

let callbackPromise: Promise<boolean> | null = null

/**
 * Reads the OAuth result from the query string and restores the hash route.
 * Call before the router starts.
 */
export function handleSpotifyCallback(): Promise<boolean> {
  if (callbackPromise) return callbackPromise
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const error = params.get('error')
  if (!code && !error) return Promise.resolve(false)

  const pending = readStored<PendingAuth>('session', PENDING_KEY)
  removeStored('session', PENDING_KEY)
  const returnHash = pending?.returnHash.startsWith('#/') ? pending.returnHash : ''
  window.history.replaceState(null, '', `${window.location.pathname}${returnHash}`)

  const fail = (message: string) => {
    writeStored('session', AUTH_ERROR_KEY, message)
    return false
  }

  if (!pending || params.get('state') !== pending.state) {
    callbackPromise = Promise.resolve(fail('The Spotify sign-in could not be verified. Please try again.'))
  } else if (error || !code) {
    callbackPromise = Promise.resolve(
      fail(error === 'access_denied' ? 'Spotify sign-in was cancelled.' : 'Spotify sign-in failed. Please try again.'),
    )
  } else {
    callbackPromise = requestToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: pending.redirectUri,
      client_id: pending.clientId,
      code_verifier: pending.verifier,
    })
      .then((data) => {
        storeToken(data, pending.clientId, null)
        return true
      })
      .catch(() => fail('Spotify sign-in failed. Please try again.'))
  }
  return callbackPromise
}

export function takeAuthError(): string | null {
  const message = readStored<string>('session', AUTH_ERROR_KEY)
  removeStored('session', AUTH_ERROR_KEY)
  return message
}

export function hasSpotifyToken(): boolean {
  return readStored<StoredToken>('session', TOKEN_KEY) !== null
}

export function disconnectSpotify() {
  removeStored('session', TOKEN_KEY)
}

let refreshing: Promise<StoredToken> | null = null

function refreshToken(token: StoredToken): Promise<StoredToken> {
  refreshing ??= (async () => {
    if (!token.refreshToken) {
      disconnectSpotify()
      throw new SpotifyError(401, 'Your Spotify connection expired.')
    }
    try {
      const data = await requestToken({
        grant_type: 'refresh_token',
        refresh_token: token.refreshToken,
        client_id: token.clientId,
      })
      return storeToken(data, token.clientId, token.refreshToken)
    } catch (error) {
      if (error instanceof SpotifyError && error.status >= 400 && error.status < 500 && error.status !== 429) {
        disconnectSpotify()
        throw new SpotifyError(401, 'Your Spotify connection expired.')
      }
      throw error
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function apiGet<T>(path: string): Promise<T | null> {
  let token = readStored<StoredToken>('session', TOKEN_KEY)
  if (!token) throw new SpotifyError(401, 'Spotify is not connected.')
  if (token.expiresAt - 60_000 < Date.now()) token = await refreshToken(token)

  const send = (accessToken: string) =>
    fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${accessToken}` } })

  let response = await send(token.accessToken)
  if (response.status === 401) {
    token = await refreshToken(token)
    response = await send(token.accessToken)
  }
  if (response.ok) return (await response.json()) as T
  if (response.status === 404 || response.status === 400) return null
  if (response.status === 401) disconnectSpotify()
  const retryAfter = Number(response.headers.get('Retry-After'))
  throw new SpotifyError(
    response.status,
    `Spotify returned ${response.status}.`,
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 30_000,
  )
}

export const getTrack = (id: string) => apiGet<SpotifyTrack>(`/tracks/${encodeURIComponent(id)}`)
export const getArtist = (id: string) => apiGet<SpotifyArtist>(`/artists/${encodeURIComponent(id)}`)

export async function searchArtists(name: string): Promise<SpotifyArtist[]> {
  const params = new URLSearchParams({ q: name, type: 'artist', limit: '5' })
  const result = await apiGet<{ artists?: { items?: SpotifyArtist[] } }>(`/search?${params}`)
  return result?.artists?.items ?? []
}

export async function searchAlbums(name: string, artist: string): Promise<SpotifyAlbum[]> {
  const params = new URLSearchParams({ q: `${name} ${artist}`, type: 'album', limit: '5' })
  const result = await apiGet<{ albums?: { items?: SpotifyAlbum[] } }>(`/search?${params}`)
  return result?.albums?.items ?? []
}

/** Public oEmbed lookup. A track's thumbnail is its album cover. */
export async function getOEmbedThumbnail(trackId: string): Promise<string | null> {
  const target = `https://open.spotify.com/track/${trackId}`
  const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(target)}`, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (response.status === 429) throw new SpotifyError(429, 'Spotify is limiting requests.', 30_000)
  if (response.status >= 500) throw new SpotifyError(response.status, 'Spotify is unavailable.')
  if (!response.ok) return null
  const data = (await response.json()) as { thumbnail_url?: string | null }
  return data.thumbnail_url ?? null
}
