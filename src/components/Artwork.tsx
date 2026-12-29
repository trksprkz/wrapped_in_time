import { useSyncExternalStore } from 'react'
import { artworkKey, disableArtwork, enableArtwork, getArtworkState, subscribeArtwork } from '../lib/artwork'
import type { RankedItem } from '../lib/types'
import { useHistory } from '../state/HistoryContext'

function External({ href, children }: { href: string; children: string }) {
  return (
    <a className="text-link" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

export function ArtworkControls({ artists }: { artists: RankedItem[] }) {
  const { history } = useHistory()
  const { enabled, error, images } = useSyncExternalStore(subscribeArtwork, getArtworkState)

  if (history.isDemo) return null

  const credited = [...new Map(artists.map((artist) => [artist.id, artist])).values()].flatMap((artist) => {
    const artwork = images.get(artworkKey('artist', artist.id))
    return artwork?.credit ? [{ artist, link: artwork.link, credit: artwork.credit }] : []
  })

  return (
    <section className="artwork-controls" aria-label="Artwork">
      <div className="artwork-bar">
        <p className="muted">
          {enabled ? (
            <>
              Artist photos from <External href="https://commons.wikimedia.org">Wikimedia Commons</External>. Album
              covers from <External href="https://open.spotify.com">Spotify</External>, also used when an artist has no
              photo.
            </>
          ) : (
            <>
              <strong>Show artist photos and album covers?</strong> To find them, your browser sends the artist names
              in these lists to Wikimedia and some of their track IDs to Spotify. Your full history stays on this
              device.
            </>
          )}
        </p>
        {enabled ? (
          <button type="button" className="button button-secondary" onClick={disableArtwork}>
            Hide images
          </button>
        ) : (
          <button type="button" className="button" onClick={enableArtwork}>
            Show images
          </button>
        )}
      </div>
      {enabled && credited.length > 0 && (
        <details className="artwork-credits muted">
          <summary>Photo credits</summary>
          <p>Photos are cropped to fit.</p>
          <ul>
            {credited.map(({ artist, link, credit }) => (
              <li key={artist.id}>
                <External href={link}>{artist.name}</External>: {credit.author && `${credit.author}, `}
                {credit.licenseUrl ? <External href={credit.licenseUrl}>{credit.license}</External> : credit.license}
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
