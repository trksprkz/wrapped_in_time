import { Link, useNavigate } from 'react-router-dom'
import { BarChart } from '../components/BarChart'
import { RequireData } from '../components/RequireData'
import { detailPath } from '../components/RankList'
import { formatHours, formatNumber } from '../lib/format'
import { useHistory } from '../state/HistoryContext'

function TimelineContent() {
  const { years, plays } = useHistory()
  const navigate = useNavigate()
  const totalMs = years.reduce((sum, year) => sum + year.msPlayed, 0)
  const maxHours = Math.max(...years.map((year) => year.msPlayed), 1)

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Timeline</p>
        <h1>
          {years[0]?.year}
          {years.length > 1 && ` – ${years[years.length - 1].year}`}
        </h1>
        <p className="lede">
          {formatHours(totalMs)} of music across {formatNumber(plays.length)} streams and {years.length}{' '}
          {years.length === 1 ? 'year' : 'years'}.
        </p>
      </header>

      {years.length > 1 && (
        <section className="panel">
          <div className="panel-heading">
            <h2>Listening time by year</h2>
            <Link to="/compare" className="text-link">
              Compare two years
            </Link>
          </div>
          <BarChart
            ariaLabel="Listening hours by year"
            data={years.map((year) => ({
              label: String(year.year),
              value: Math.round(year.msPlayed / 3_600_000),
              detail: `${year.year}: ${formatHours(year.msPlayed)}, ${formatNumber(year.plays)} plays`,
            }))}
            onSelect={(label) => navigate(`/year/${label}`)}
          />
          <p className="chart-caption">Hours of music listened. Select a bar to open that year.</p>
        </section>
      )}

      <ol className="year-grid">
        {[...years].reverse().map((year) => {
          const artist = year.topArtists[0]
          const track = year.topTracks[0]
          return (
            <li key={year.year} className="year-card">
              <Link to={`/year/${year.year}`} className="year-card-link">
                <div className="year-card-top">
                  <span className="year-card-year">{year.year}</span>
                  <span className="year-card-hours">{formatHours(year.msPlayed)}</span>
                </div>
                <span className="year-card-meter" aria-hidden="true">
                  <span style={{ width: `${Math.max(3, (year.msPlayed / maxHours) * 100)}%` }} />
                </span>
                <dl className="year-card-details">
                  <div>
                    <dt>Top artist</dt>
                    <dd>{artist ? artist.name : '—'}</dd>
                  </div>
                  <div>
                    <dt>Top song</dt>
                    <dd>
                      {track ? track.name : '—'}
                      {track && <span>{track.subtitle}</span>}
                    </dd>
                  </div>
                  <div>
                    <dt>Plays</dt>
                    <dd>{formatNumber(year.plays)}</dd>
                  </div>
                  <div>
                    <dt>Artists</dt>
                    <dd>{formatNumber(year.uniqueArtists)}</dd>
                  </div>
                </dl>
                {year.coverageNote && <p className="coverage-note">{year.coverageNote}</p>}
              </Link>
              {artist && (
                <Link className="year-card-artist" to={detailPath('artist', artist.id)}>
                  Follow {artist.name} across the years
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function Timeline() {
  return (
    <RequireData>
      <TimelineContent />
    </RequireData>
  )
}
