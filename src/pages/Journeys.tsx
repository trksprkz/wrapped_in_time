import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BarChart } from '../components/BarChart'
import { detailPath } from '../components/RankList'
import { RequireData } from '../components/RequireData'
import { Stat } from '../components/Stat'
import { formatDate, formatHours, formatNumber } from '../lib/format'
import { buildJourneys, fillYearGaps } from '../lib/stats'
import type { Journey } from '../lib/types'
import { useHistory } from '../state/HistoryContext'

type Kind = 'artist' | 'track'

const PAGE_SIZE = 50

const labels = {
  artist: { plural: 'Artists', singular: 'Artist', path: '/artists', search: 'Search artists' },
  track: { plural: 'Songs', singular: 'Song', path: '/songs', search: 'Search songs or artists' },
}

function useJourneys(kind: Kind): Journey[] {
  const { plays } = useHistory()
  return useMemo(() => buildJourneys(plays, kind), [plays, kind])
}

function JourneyList({ kind }: { kind: Kind }) {
  const journeys = useJourneys(kind)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'plays' | 'recent' | 'years'>('plays')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const copy = labels[kind]

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    const matches = needle
      ? journeys.filter(
          (journey) =>
            journey.name.toLocaleLowerCase().includes(needle) ||
            journey.subtitle.toLocaleLowerCase().includes(needle),
        )
      : [...journeys]
    if (sort === 'recent') matches.sort((a, b) => b.lastPlay - a.lastPlay)
    if (sort === 'years') matches.sort((a, b) => b.activeYears - a.activeYears || b.plays - a.plays)
    return matches
  }, [journeys, query, sort])

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">{copy.plural}</p>
        <h1>{kind === 'artist' ? 'Artist journeys' : 'Song journeys'}</h1>
        <p className="lede">
          {formatNumber(journeys.length)} {copy.plural.toLowerCase()} in your history. Open one to see when you
          first played it, its peak year, and how it changed.
        </p>
      </header>

      <div className="list-controls">
        <label className="search-field">
          <span className="visually-hidden">{copy.search}</span>
          <input
            type="search"
            placeholder={copy.search}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setLimit(PAGE_SIZE)
            }}
          />
        </label>
        <label className="select-label">
          <span>Sort by</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
            <option value="plays">Most played</option>
            <option value="years">Most years</option>
            <option value="recent">Recently played</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="muted">No matches for “{query}”.</p>
      ) : (
        <div className="panel table-panel">
          <table className="journey-table">
            <thead>
              <tr>
                <th scope="col">{copy.singular}</th>
                <th scope="col" className="numeric">Plays</th>
                <th scope="col" className="numeric">Time</th>
                <th scope="col" className="numeric">First played</th>
                <th scope="col" className="numeric">Peak year</th>
                <th scope="col" className="numeric">Years</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, limit).map((journey) => (
                <tr key={journey.id}>
                  <td>
                    <Link to={detailPath(kind, journey.id)} className="table-name">
                      {journey.name}
                    </Link>
                    {journey.subtitle && <span className="rank-subtitle">{journey.subtitle}</span>}
                  </td>
                  <td className="numeric">{formatNumber(journey.plays)}</td>
                  <td className="numeric">{formatHours(journey.msPlayed)}</td>
                  <td className="numeric">{formatDate(journey.firstPlay)}</td>
                  <td className="numeric">{journey.peakYear}</td>
                  <td className="numeric">{journey.activeYears}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > limit && (
            <button type="button" className="button button-secondary show-more" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show more ({formatNumber(filtered.length - limit)} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function JourneyDetail({ kind }: { kind: Kind }) {
  const { id = '' } = useParams()
  const journeys = useJourneys(kind)
  const { allYears, plays } = useHistory()
  const navigate = useNavigate()
  const copy = labels[kind]
  const journey = journeys.find((item) => item.id === id)

  const related = useMemo(() => {
    if (!journey || kind !== 'artist') return []
    return buildJourneys(
      plays.filter((play) => play.artistName.toLocaleLowerCase() === journey.id),
      'track',
    ).slice(0, 10)
  }, [journey, kind, plays])

  if (!journey) {
    return (
      <section className="empty-state">
        <h1>{copy.singular} not found</h1>
        <p>This {copy.singular.toLowerCase()} is not in the imported history.</p>
        <Link className="button" to={copy.path}>
          Back to {copy.plural.toLowerCase()}
        </Link>
      </section>
    )
  }

  const firstYear = allYears[0]
  const lastYear = allYears[allYears.length - 1]
  const points = fillYearGaps(journey.years, firstYear, lastYear)
  const heardYears = points.filter((point) => point.plays > 0).map((point) => point.year)
  const gaps = points
    .filter((point) => point.plays === 0 && point.year > heardYears[0] && point.year < heardYears[heardYears.length - 1])
    .map((point) => point.year)
  const lastHeardYear = new Date(journey.lastPlay).getFullYear()

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">
          <Link to={copy.path}>{copy.plural}</Link> / {copy.singular}
        </p>
        <h1>{journey.name}</h1>
        {journey.subtitle && <p className="lede">{journey.subtitle}</p>}
      </header>

      <div className="stat-grid">
        <Stat label="Plays" value={formatNumber(journey.plays)} />
        <Stat label="Listening time" value={formatHours(journey.msPlayed)} />
        <Stat label="First played" value={formatDate(journey.firstPlay)} />
        <Stat label="Last played" value={formatDate(journey.lastPlay)} />
        <Stat label="Peak year" value={String(journey.peakYear)} />
      </div>

      <section className="panel">
        <h2>Plays by year</h2>
        <BarChart
          ariaLabel={`Plays of ${journey.name} by year`}
          data={points.map((point) => ({
            label: String(point.year),
            value: point.plays,
            detail: `${point.year}: ${formatNumber(point.plays)} plays, ${formatHours(point.msPlayed)}`,
          }))}
          onSelect={(label) => navigate(`/year/${label}`)}
        />
        <p className="chart-caption">
          Peak in {journey.peakYear}.
          {lastHeardYear < lastYear && ` No plays recorded after ${lastHeardYear}.`}
          {gaps.length > 0 && ` No plays in ${gaps.join(', ')}.`}
          {' '}Select a bar to open that year.
        </p>
      </section>

      {kind === 'artist' && related.length > 0 && (
        <section className="panel">
          <h2>Most played songs by {journey.name}</h2>
          <ol className="rank-list">
            {related.map((song, index) => (
              <li key={song.id}>
                <Link className="rank-row" to={detailPath('track', song.id)}>
                  <span className="rank-number">{index + 1}</span>
                  <span className="rank-text">
                    <span className="rank-name">{song.name}</span>
                    <span className="rank-subtitle">
                      First played {formatDate(song.firstPlay)} · peak {song.peakYear}
                    </span>
                  </span>
                  <span className="rank-stats">
                    <strong>{formatNumber(song.plays)}</strong> plays
                    <span>{formatHours(song.msPlayed)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

export function Artists() {
  return (
    <RequireData>
      <JourneyList kind="artist" />
    </RequireData>
  )
}

export function ArtistDetail() {
  return (
    <RequireData>
      <JourneyDetail kind="artist" />
    </RequireData>
  )
}

export function Songs() {
  return (
    <RequireData>
      <JourneyList kind="track" />
    </RequireData>
  )
}

export function SongDetail() {
  return (
    <RequireData>
      <JourneyDetail kind="track" />
    </RequireData>
  )
}
