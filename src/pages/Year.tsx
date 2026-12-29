import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArtworkControls } from '../components/Artwork'
import { RankList } from '../components/RankList'
import { RequireData } from '../components/RequireData'
import { Stat } from '../components/Stat'
import { formatHours, formatNumber } from '../lib/format'
import { useHistory } from '../state/HistoryContext'

function YearContent() {
  const { year: yearParam } = useParams()
  const { years, allYears } = useHistory()
  const navigate = useNavigate()
  const yearNumber = Number(yearParam)
  const index = years.findIndex((item) => item.year === yearNumber)
  const summary = years[index]

  if (!summary) {
    return (
      <section className="empty-state">
        <h1>No history for {yearParam}</h1>
        <p>The imported history has no music streams in that year.</p>
        <Link className="button" to="/timeline">
          Back to timeline
        </Link>
      </section>
    )
  }

  const previous = years[index - 1]
  const next = years[index + 1]
  const skipRate = summary.streams > 0 ? summary.skips / summary.streams : 0

  return (
    <div className="page">
      <header className="page-header year-header">
        <div>
          <p className="eyebrow">
            <Link to="/timeline">Timeline</Link> / {summary.year}
          </p>
          <h1>{summary.year}</h1>
          {summary.coverageNote && <p className="coverage-note">{summary.coverageNote}</p>}
        </div>
        <div className="year-switcher">
          {previous ? (
            <Link className="button button-secondary" to={`/year/${previous.year}`}>
              ← {previous.year}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link className="button button-secondary" to={`/year/${next.year}`}>
              {next.year} →
            </Link>
          )}
          {allYears.length > 1 && (
            <label className="select-label">
              <span className="visually-hidden">Compare with</span>
              <select
                value=""
                onChange={(event) => {
                  if (event.target.value) {
                    navigate(`/compare?from=${summary.year}&to=${event.target.value}`)
                  }
                }}
              >
                <option value="">Compare with…</option>
                {allYears
                  .filter((year) => year !== summary.year)
                  .map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
      </header>

      <div className="stat-grid">
        <Stat label="Listening time" value={formatHours(summary.msPlayed)} />
        <Stat label="Plays" value={formatNumber(summary.plays)} note="Streams of 30 seconds or more" />
        <Stat label="Artists" value={formatNumber(summary.uniqueArtists)} />
        <Stat label="Songs" value={formatNumber(summary.uniqueTracks)} />
        <Stat
          label="Skipped"
          value={`${Math.round(skipRate * 100)}%`}
          note={`${formatNumber(summary.skips)} of ${formatNumber(summary.streams)} streams`}
        />
      </div>

      <ArtworkControls hasAlbums={summary.topAlbums.length > 0} />

      <div className="ranking-grid">
        <section className="panel">
          <h2>Top artists</h2>
          <RankList items={summary.topArtists} kind="artist" />
        </section>
        <section className="panel">
          <h2>Top songs</h2>
          <RankList items={summary.topTracks} kind="track" />
        </section>
        <section className="panel">
          <h2>Top albums</h2>
          <RankList
            items={summary.topAlbums}
            kind="album"
            emptyMessage="Album names are included in the extended streaming history export."
          />
        </section>
      </div>
    </div>
  )
}

export function Year() {
  return (
    <RequireData>
      <YearContent />
    </RequireData>
  )
}
