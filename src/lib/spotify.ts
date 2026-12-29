export class SpotifyError extends Error {
  status: number
  retryAfterMs: number

  constructor(status: number, message: string, retryAfterMs = 0) {
    super(message)
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

export function spotifyIdFromUri(uri: string | null | undefined): string | null {
  const match = uri?.match(/^spotify:track:([0-9A-Za-z]{22})$/)
  return match ? match[1] : null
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
  return data.thumbnail_url?.startsWith('https://') ? data.thumbnail_url : null
}
