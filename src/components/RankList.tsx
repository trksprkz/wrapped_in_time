import { Link } from 'react-router-dom'
import { formatHours, formatNumber } from '../lib/format'
import type { RankedItem } from '../lib/types'

interface RankListProps {
  items: RankedItem[]
  kind: 'artist' | 'track' | 'album'
  emptyMessage?: string
  limit?: number
}

export function detailPath(kind: 'artist' | 'track', id: string): string {
  return `/${kind === 'artist' ? 'artists' : 'songs'}/${encodeURIComponent(id)}`
}

export function RankList({ items, kind, emptyMessage = 'Nothing to show for this year.', limit }: RankListProps) {
  const visible = limit ? items.slice(0, limit) : items
  if (visible.length === 0) return <p className="muted">{emptyMessage}</p>
  const max = Math.max(...visible.map((item) => item.plays), 1)

  return (
    <ol className="rank-list">
      {visible.map((item) => {
        const content = (
          <>
            <span className="rank-number">{item.rank}</span>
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
            {kind === 'album' ? (
              <div className="rank-row">{content}</div>
            ) : (
              <Link className="rank-row" to={detailPath(kind, item.id)}>
                {content}
              </Link>
            )}
          </li>
        )
      })}
    </ol>
  )
}
