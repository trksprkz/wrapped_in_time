import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useHistory } from '../state/HistoryContext'

export function RequireData({ children }: { children: ReactNode }) {
  const { ready, plays } = useHistory()

  if (!ready) return <p className="muted page-status">Loading saved history…</p>

  if (plays.length === 0) {
    return (
      <section className="empty-state">
        <h1>No listening history yet</h1>
        <p>Import your Spotify streaming history to see how your listening changed from year to year. YouTube Music and Apple Music are coming soon.</p>
        <Link className="button" to="/">
          Go to import
        </Link>
      </section>
    )
  }

  return children
}
