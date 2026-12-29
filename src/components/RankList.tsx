import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import {
  artworkKey,
  getArtworkState,
  indexTrackIds,
  requestArtwork,
  subscribeArtwork,
  type Artwork,
  type ArtworkKind,
} from '../lib/artwork'
import { formatHours, formatNumber } from '../lib/format'
import type { Play, RankedItem } from '../lib/types'
import { useHistory } from '../state/HistoryContext'

interface RankListProps {
  items: RankedItem[]
  kind: 'artist' | 'track' | 'album'
  emptyMessage?: string
  limit?: number
}

export function detailPath(kind: 'artist' | 'track', id: string): string {
  return `/${kind === 'artist' ? 'artists' : 'songs'}/${encodeURIComponent(id)}`
}

const trackIndexes = new WeakMap<Play[], Map<string, string>>()

function trackIndexFor(plays: Play[]) {
  let index = trackIndexes.get(plays)
  if (!index) {
    index = indexTrackIds(plays)
    trackIndexes.set(plays, index)
  }
  return index
}

function Thumbnail({ artwork, name }: { artwork: Artwork | null | undefined; name: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  if (artwork && broken !== artwork.image) {
    return (
      <img
        className={artwork.credit ? 'rank-art rank-art-photo' : 'rank-art'}
        src={artwork.image}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(artwork.image)}
      />
    )
  }
  return (
    <span className="rank-art rank-art-empty" aria-hidden="true">
      {Array.from(name)[0]?.toLocaleUpperCase()}
    </span>
  )
}

export function RankList({ items, kind, emptyMessage = 'Nothing to show for this year.', limit }: RankListProps) {
  const { plays, history } = useHistory()
  const artwork = useSyncExternalStore(subscribeArtwork, getArtworkState)
  const visible = limit ? items.slice(0, limit) : items
  const artKind: ArtworkKind | null = kind === 'track' || history.isDemo || !artwork.enabled ? null : kind

  useEffect(() => {
    if (!artKind) return
    const index = trackIndexFor(plays)
    requestArtwork(
      (limit ? items.slice(0, limit) : items).map((item) => ({
        kind: artKind,
        id: item.id,
        name: item.name,
        trackId: index.get(artworkKey(artKind, item.id)) ?? null,
      })),
    )
  }, [artKind, items, limit, plays])

  if (visible.length === 0) return <p className="muted">{emptyMessage}</p>
  const max = Math.max(...visible.map((item) => item.plays), 1)
  const artFor = (item: RankedItem) => (artKind ? artwork.images.get(artworkKey(artKind, item.id)) : undefined)
  const showArt = artKind !== null && (artKind === 'artist' || trackIndexFor(plays).size > 0)
  const rowClass = showArt ? 'rank-row has-art' : 'rank-row'

  return (
    <ol className="rank-list">
      {visible.map((item) => {
        const art = artFor(item)
        const content = (
          <>
            <span className="rank-number">{item.rank}</span>
            {showArt && artKind && <Thumbnail artwork={art} name={item.name} />}
            <span className="rank-text">
              <span className="rank-name">{item.name}</span>
              {item.subtitle && <span className="rank-subtitle">{item.subtitle}</span>}
              <span className="rank-bar" aria-hidden="true">
                <span style={{ width: `${Math.max(4, (item.plays / max) * 100)}%` }} />
              </span>
            </span>
            <span className="rank-stats">
              <strong>{formatNumber(item.plays)}</strong> plays
              <span>{formatHours(item.msPlayed)}</span>
            </span>
          </>
        )
        return (
          <li key={item.id}>
            {kind !== 'album' ? (
              <Link className={rowClass} to={detailPath(kind, item.id)}>
                {content}
              </Link>
            ) : art ? (
              <a className={rowClass} href={art.link} target="_blank" rel="noreferrer" title="Listen on Spotify">
                {content}
              </a>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
