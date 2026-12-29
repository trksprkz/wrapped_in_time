import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { artworkKey, indexTrackIds, lookupArtwork, pickImage, type ArtworkRequest } from './artwork'
import { codeChallenge, spotifyIdFromUri } from './spotify'
import type { Play } from './types'

const TRACK = '4cOdK2wGLETKBW3PvgPWqT'
const image = (name: string) => [{ url: `https://i.scdn.co/image/${name}`, width: 160 }]

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

function mockApi(routes: Record<string, unknown>) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    const path = new URL(url).pathname
    calls.push(path)
    return path in routes ? Response.json(routes[path]) : new Response('{}', { status: 404 })
  })
  return calls
}

const artist: ArtworkRequest = { kind: 'artist', id: 'rick astley', name: 'Rick Astley', subtitle: '', trackId: TRACK }
const album: ArtworkRequest = { kind: 'album', id: 'x', name: 'Whenever', subtitle: 'Rick Astley', trackId: TRACK }

beforeEach(() => {
  const sessionStorage = memoryStorage()
  sessionStorage.setItem(
    'years-in-music:spotify-token',
    JSON.stringify({ accessToken: 'test', refreshToken: null, expiresAt: Date.now() + 3_600_000, clientId: 'c' }),
  )
  vi.stubGlobal('window', { sessionStorage, localStorage: memoryStorage() })
})

afterEach(() => vi.unstubAllGlobals())

describe('artwork', () => {
  it('accepts only real Spotify track IDs', () => {
    expect(spotifyIdFromUri(`spotify:track:${TRACK}`)).toBe(TRACK)
    expect(spotifyIdFromUri('spotify:track:demo-harbor-lights')).toBeNull()
    expect(spotifyIdFromUri('spotify:local:a:b:c:200')).toBeNull()
    const play = { artistName: 'Rick Astley', albumName: 'Whenever', trackUri: `spotify:track:${TRACK}` } as Play
    expect(indexTrackIds([play]).get(artworkKey('artist', 'rick astley'))).toBe(TRACK)
  })

  it('creates the RFC 7636 PKCE challenge', async () => {
    expect(await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('picks the smallest sharp image', () => {
    const images = [640, 300, 64].map((width) => ({ url: `https://i.scdn.co/${width}`, width }))
    expect(pickImage(images)).toBe('https://i.scdn.co/300')
    expect(pickImage([{ url: 'javascript:alert(1)', width: 300 }])).toBeNull()
  })

  it('loads album covers without signing in', async () => {
    mockApi({ '/oembed': { thumbnail_url: 'https://i.scdn.co/image/cover' } })
    expect(await lookupArtwork(album, false)).toEqual({
      image: 'https://i.scdn.co/image/cover',
      link: `https://open.spotify.com/track/${TRACK}`,
    })
    expect(await lookupArtwork(artist, false)).toBeNull()
  })

  it('finds the matching artist and album through the track', async () => {
    const calls = mockApi({
      [`/v1/tracks/${TRACK}`]: {
        id: TRACK,
        artists: [{ id: 'other', name: 'Someone Else' }, { id: 'rick', name: 'Rick Astley' }],
        album: { id: 'alb', name: 'Whenever', images: image('cover'), artists: [] },
      },
      '/v1/artists/rick': { id: 'rick', name: 'Rick Astley', images: image('rick') },
    })
    expect((await lookupArtwork(artist, true))?.link).toBe('https://open.spotify.com/artist/rick')
    expect((await lookupArtwork(album, true))?.link).toBe('https://open.spotify.com/album/alb')
    expect(calls.filter((path) => path.includes('/tracks/'))).toHaveLength(1)
  })

  it('requires an exact name match when searching', async () => {
    mockApi({ '/v1/search': { artists: { items: [{ id: 'r2', name: 'Rick Astley Tribute', images: image('t') }] } } })
    expect(await lookupArtwork({ ...artist, trackId: null }, true)).toBeNull()
    mockApi({ '/v1/search': { artists: { items: [{ id: 'r1', name: 'rick astley', images: image('r') }] } } })
    expect((await lookupArtwork({ ...artist, trackId: null }, true))?.image).toBe('https://i.scdn.co/image/r')
  })
})
