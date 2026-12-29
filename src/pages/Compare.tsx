import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RequireData } from '../components/RequireData'
import { ArtworkControls } from '../components/Artwork'
import { detailPath, RankList } from '../components/RankList'
import { Stat } from '../components/Stat'
import { formatHours, formatNumber, formatPercent } from '../lib/format'
import { compareYears } from '../lib/stats'
import type { RankChange, RankedItem } from '../lib/types'
import { useHistory } from '../state/HistoryContext'

function movement(change: RankChange): { label: string; className: string } {
  if (change.fromRank === null || change.toRank === null) return { label: '', className: '' }
  const difference = change.fromRank - change.toRank
  if (difference > 0) return { label: `↑ ${difference}`, className: 'move-up' }
  if (difference < 0) return { label: `↓ ${Math.abs(difference)}`, className: 'move-down' }
  return { label: '—', className: 'move-same' }
}

function ChangeList({
  items,
  kind,
  fromYear,
  toYear,
  limit = 15,
}: {
  items: RankChange[]
  kind: 'artist' | 'track'
  fromYear: number
  toYear: number
  limit?: number
}) {
  if (items.length === 0) return <p className="muted">No {kind === 'artist' ? 'artists' : 'songs'} appear in both years.</p>
  return (
    <ul className="change-list">
      {items.slice(0, limit).map((item) => {
        const move = movement(item)
        return (
          <li key={item.id}>
            <Link to={detailPath(kind, item.id)}>
              <span className="change-name">
                {item.name}
                {item.subtitle && <span className="rank-subtitle">{item.subtitle}</span>}
              </span>
              <span className="change-ranks">
                #{item.fromRank} in {fromYear} → #{item.toRank} in {toYear}
              </span>
              <span className={`change-move ${move.className}`}>{move.label}</span>
              <span className="change-plays">
                {formatNumber(item.fromPlays)} → {formatNumber(item.toPlays)} plays
              </span>
            </Link>
          </li>
        )
      })}
      {items.length > limit && <li className="muted list-more">and {formatNumber(items.length - limit)} more</li>}
    </ul>
  )
}

function UniqueList({ items, kind }: { items: RankedItem[]; kind: 'artist' | 'track' }) {
  if (items.length === 0) return <p className="muted">None.</p>
  return (
    <ul className="unique-list">
      {items.slice(0, 10).map((item) => (
        <li key={item.id}>
          <Link to={detailPath(kind, item.id)}>
            <span>
              {item.name}
              {item.subtitle && <span className="rank-subtitle">{item.subtitle}</span>}
            </span>
            <span className="muted">{formatNumber(item.plays)} plays</span>
          </Link>
        </li>
      ))}
      {items.length > 10 && <li className="muted list-more">and {formatNumber(items.length - 10)} more</li>}
    </ul>
  )
}

function CompareContent() {
  const { plays, allYears } = useHistory()
  const [params, setParams] = useSearchParams()

  const defaultTo = allYears[allYears.length - 1]
  const defaultFrom = allYears.length > 1 ? allYears[0] : defaultTo

  const parseYear = (value: string | null, fallback: number) => {
    const year = Number(value)
    return allYears.includes(year) ? year : fallback
  }
  const fromYear = parseYear(params.get('from'), defaultFrom)
  const toYear = parseYear(params.get('to'), defaultTo)

  const comparison = useMemo(() => compareYears(plays, fromYear, toYear), [plays, fromYear, toYear])

  function update(key: 'from' | 'to', value: string) {
    const next = new URLSearchParams(params)
    next.set('from', String(fromYear))
    next.set('to', String(toYear))
    next.set(key, value)
    setParams(next, { replace: true })
  }

  function swap() {
    setParams({ from: String(toYear), to: String(fromYear) }, { replace: true })
  }

  if (allYears.length < 2) {
    return (
      <section className="empty-state">
        <h1>Only one year of history</h1>
        <p>
          Comparing years needs at least two years of listening. The extended streaming history export covers the
          lifetime of your account.
        </p>
        <Link className="button" to={`/year/${allYears[0]}`}>
          View {allYears[0]}
        </Link>
      </section>
    )
  }

  const hoursChange =
    comparison && comparison.from.msPlayed > 0
      ? (comparison.to.msPlayed - comparison.from.msPlayed) / comparison.from.msPlayed
      : null

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Compare</p>
        <h1>
          {fromYear} and {toYear}
        </h1>
      </header>

      <div className="compare-controls">
        <label>
          <span>First year</span>
          <select value={fromYear} onChange={(event) => update('from', event.target.value)}>
            {allYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="button button-secondary swap-button" onClick={swap} aria-label="Swap years">
          ⇄
        </button>
        <label>
          <span>Second year</span>
          <select value={toYear} onChange={(event) => update('to', event.target.value)}>
            {allYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
      </div>

      {fromYear === toYear && <p className="notice">Choose two different years to see what changed.</p>}

      {comparison && (
        <>
          <div className="stat-grid compare-stats">
            <Stat
              label="Listening time"
              value={`${formatHours(comparison.from.msPlayed)} → ${formatHours(comparison.to.msPlayed)}`}
              note={
                hoursChange === null
                  ? undefined
                  : `${hoursChange >= 0 ? '+' : '−'}${Math.abs(Math.round(hoursChange * 100))}% in ${toYear}`
              }
            />
            <Stat
              label="Plays"
              value={`${formatNumber(comparison.from.plays)} → ${formatNumber(comparison.to.plays)}`}
            />
            <Stat
              label="Artists in common"
              value={formatNumber(comparison.sharedArtists.length)}
              note={`${formatPercent(comparison.artistOverlap)} of all artists across both years`}
            />
            <Stat
              label="Songs in common"
              value={formatNumber(comparison.sharedTracks.length)}
              note={`${formatPercent(comparison.trackOverlap)} of all songs across both years`}
            />
          </div>

          <ArtworkControls artists={[...comparison.from.topArtists, ...comparison.to.topArtists]} />

          <div className="side-by-side">
            <section className="panel">
              <h2>Top artists in {fromYear}</h2>
              <RankList items={comparison.from.topArtists} kind="artist" />
            </section>
            <section className="panel">
              <h2>Top artists in {toYear}</h2>
              <RankList items={comparison.to.topArtists} kind="artist" />
            </section>
            <section className="panel">
              <h2>Top songs in {fromYear}</h2>
              <RankList items={comparison.from.topTracks} kind="track" />
            </section>
            <section className="panel">
              <h2>Top songs in {toYear}</h2>
              <RankList items={comparison.to.topTracks} kind="track" />
            </section>
          </div>

          <div className="ranking-grid two-columns">
            <section className="panel">
              <h2>Artists heard in both years</h2>
              <p className="muted">Ordered by rank in {toYear}. Arrows show movement from {fromYear}.</p>
              <ChangeList items={comparison.sharedArtists} kind="artist" fromYear={fromYear} toYear={toYear} />
            </section>
            <section className="panel">
              <h2>Songs heard in both years</h2>
              <p className="muted">Ordered by rank in {toYear}. Arrows show movement from {fromYear}.</p>
              <ChangeList items={comparison.sharedTracks} kind="track" fromYear={fromYear} toYear={toYear} />
            </section>
          </div>

          <div className="ranking-grid">
            <section className="panel">
              <h2>Artists only in {fromYear}</h2>
              <p className="muted">Played in {fromYear} and absent from {toYear}.</p>
              <UniqueList items={comparison.artistsOnlyInFrom} kind="artist" />
            </section>
            <section className="panel">
              <h2>Artists only in {toYear}</h2>
              <p className="muted">Played in {toYear} and absent from {fromYear}.</p>
              <UniqueList items={comparison.artistsOnlyInTo} kind="artist" />
            </section>
            <section className="panel">
              <h2>Songs only in {fromYear}</h2>
              <p className="muted">Played in {fromYear} and absent from {toYear}.</p>
              <UniqueList items={comparison.tracksOnlyInFrom} kind="track" />
            </section>
            <section className="panel">
              <h2>Songs only in {toYear}</h2>
              <p className="muted">Played in {toYear} and absent from {fromYear}.</p>
              <UniqueList items={comparison.tracksOnlyInTo} kind="track" />
            </section>
          </div>
        </>
      )}
    </div>
  )
}

export function Compare() {
  return (
    <RequireData>
      <CompareContent />
    </RequireData>
  )
}
