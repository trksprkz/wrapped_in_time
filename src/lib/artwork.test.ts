import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { artworkKey, disableArtwork, enableArtwork, getArtworkState, indexTrackIds, requestArtwork } from './artwork'
import { spotifyIdFromUri } from './spotify'
import type { Play } from './types'
import { buildArtistQuery, chooseFiles, htmlToText } from './wikimedia'

const TRACK = '4cOdK2wGLETKBW3PvgPWqT'
const OTHER = '0VjIjW4GlUZAMYd2vXMi3b'

const row = (name: string, item: string, links: number, file?: string, primary = true) => ({
  name: { value: name },
  item: { value: item },
  links: { value: String(links) },
  primary: { value: String(primary) },
  ...(file ? { image: { value: `http://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}` } } : {}),
})

const commonsPage = {
  title: 'File:Rick.jpg',
  imageinfo: [
    {
      thumburl: 'https://thumb.wikimedia.org/rick.jpg?utm_source=x',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Rick.jpg',
      extmetadata: {
        Artist: { value: '<a href="x">Jane &amp; Co</a>' },
        LicenseShortName: { value: 'CC BY 4.0' },
        LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0' },
        AttributionRequired: { value: 'true' },
      },
    },
  ],
}

function mockFetch(wikidataUp = true) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    const host = new URL(url).host
    calls.push(host)
    if (host === 'query.wikidata.org') {
      if (!wikidataUp) return new Response('', { status: 503 })
      return Response.json({ results: { bindings: [row('Rick Astley', 'Q1', 50, 'Rick.jpg')] } })
    }
    if (host === 'commons.wikimedia.org') return Response.json({ query: { pages: [commonsPage] } })
    return Response.json({ thumbnail_url: 'https://i.scdn.co/image/cover' })
  })
  return calls
}

const rick = { kind: 'artist' as const, id: 'rick astley', name: 'Rick Astley', trackId: TRACK }
const small = { kind: 'artist' as const, id: 'small band', name: 'Small Band', trackId: OTHER }
const image = (id: string) => getArtworkState().images.get(artworkKey('artist', id))

beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  })
  disableArtwork()
})

afterEach(() => vi.unstubAllGlobals())

describe('artwork', () => {
  it('accepts only real Spotify track IDs', () => {
    expect(spotifyIdFromUri(`spotify:track:${TRACK}`)).toBe(TRACK)
    expect(spotifyIdFromUri('spotify:track:demo-harbor-lights')).toBeNull()
    const play = { artistName: 'Rick Astley', albumName: 'Whenever', trackUri: `spotify:track:${TRACK}` } as Play
    expect(indexTrackIds([play]).get(artworkKey('artist', 'rick astley'))).toBe(TRACK)
  })

  it('escapes names in the Wikidata query', () => {
    expect(buildArtistQuery(['"Weird Al" \\'])).toContain('"\\"Weird Al\\" \\\\"@en')
  })

  it('skips ambiguous artists and prefers a clearly better-known one', () => {
    const files = chooseFiles([
      row('Muse', 'Q1', 80, 'a.jpg'),
      row('Muse', 'Q2', 6, 'b.jpg'),
      row('Twin', 'Q3', 10, 'c.jpg'),
      row('Twin', 'Q4', 9, 'd.jpg'),
      row('Solo', 'Q5', 50),
      row('Solo', 'Q6', 2, 'e.jpg'),
    ])
    expect([...files]).toEqual([['muse', 'a.jpg']])
  })

  it('turns credit markup into plain text', () => {
    expect(htmlToText('<b>Jane</b> , <span style="display: none;">x</span>&#169; 2020')).toBe('Jane, © 2020')
  })

  it('makes no requests before images are turned on', () => {
    const calls = mockFetch()
    requestArtwork([rick])
    expect(calls).toEqual([])
  })

  it('uses Wikimedia photos and falls back to album covers', async () => {
    const calls = mockFetch()
    enableArtwork()
    requestArtwork([rick])
    requestArtwork([small])
    await vi.waitFor(() => expect(image('small band')).toBeTruthy())
    expect(calls.filter((host) => host === 'query.wikidata.org')).toHaveLength(1)
    expect(image('rick astley')).toEqual({
      image: 'https://thumb.wikimedia.org/rick.jpg',
      link: 'https://commons.wikimedia.org/wiki/File:Rick.jpg',
      credit: { author: 'Jane & Co', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0' },
    })
    expect(image('small band')).toEqual({
      image: 'https://i.scdn.co/image/cover',
      link: `https://open.spotify.com/track/${OTHER}`,
    })
  })

  it('shows covers without saving them when Wikimedia is down', async () => {
    mockFetch(false)
    enableArtwork()
    requestArtwork([rick])
    await vi.waitFor(() => expect(image('rick astley')?.image).toBe('https://i.scdn.co/image/cover'))
    expect(window.localStorage.getItem('years-in-music:images-cache')).toBeNull()
  })
})
