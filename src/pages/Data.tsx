import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ImportPanel } from '../components/ImportPanel'
import { formatDate, formatNumber } from '../lib/format'
import { useHistory } from '../state/HistoryContext'

export function Data() {
  const { history, plays, removeData, setIncludePrivateSessions, lastImport, ready, loadDemo } = useHistory()
  const [confirming, setConfirming] = useState(false)
  const privateCount = history.plays.filter((play) => play.privateSession).length
  const report = lastImport ?? history.report

  if (!ready) return <p className="muted page-status">Loading saved history…</p>

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Data</p>
        <h1>Your imported history</h1>
      </header>

      <section className="panel">
        <h2>Saved in this browser</h2>
        {history.plays.length === 0 ? (
          <p className="muted">No listening history is saved.</p>
        ) : (
          <dl className="data-list">
            <div>
              <dt>Source</dt>
              <dd>{history.isDemo ? 'Fictional demo history' : 'Uploaded Spotify export'}</dd>
            </div>
            <div>
              <dt>Music streams</dt>
              <dd>
                {formatNumber(history.plays.length)}
                {plays.length !== history.plays.length && ` (${formatNumber(plays.length)} included in statistics)`}
              </dd>
            </div>
            <div>
              <dt>Date range</dt>
              <dd>
                {formatDate(history.plays[0].endedAt)} – {formatDate(history.plays[history.plays.length - 1].endedAt)}
              </dd>
            </div>
            {history.importedAt && (
              <div>
                <dt>Imported</dt>
                <dd>{formatDate(history.importedAt)}</dd>
              </div>
            )}
          </dl>
        )}

        {history.plays.length > 0 && (
          <div className="button-row">
            <Link className="button" to="/timeline">
              Open timeline
            </Link>
            {confirming ? (
              <>
                <button
                  type="button"
                  className="button button-danger"
                  onClick={() => {
                    void removeData().then(() => setConfirming(false))
                  }}
                >
                  Yes, delete it
                </button>
                <button type="button" className="button button-secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="button button-secondary" onClick={() => setConfirming(true)}>
                Delete imported data
              </button>
            )}
          </div>
        )}
        {history.plays.length === 0 && (
          <button type="button" className="button button-secondary" onClick={() => void loadDemo()}>
            Load demo data
          </button>
        )}
      </section>

      <section className="panel">
        <h2>{history.plays.length > 0 && !history.isDemo ? 'Add another export' : 'Import your export'}</h2>
        <p className="muted">
          Spotify import is available now. YouTube Music and Apple Music are coming soon. Importing another Spotify
          export adds its streams to the saved history. Streams that appear in both files are counted once.
          Importing your own export replaces demo data.
        </p>
        <ImportPanel compact />
      </section>

      {report && !history.isDemo && (
        <section className="panel">
          <h2>Last import</h2>
          <dl className="data-list">
            <div>
              <dt>Files read</dt>
              <dd>{report.filesRead.length > 0 ? report.filesRead.join(', ') : 'None'}</dd>
            </div>
            {report.filesIgnored.length > 0 && (
              <div>
                <dt>Files skipped</dt>
                <dd>{report.filesIgnored.join(', ')}</dd>
              </div>
            )}
            <div>
              <dt>Podcast, audiobook, and video rows left out</dt>
              <dd>{formatNumber(report.nonMusicRows)}</dd>
            </div>
            <div>
              <dt>Duplicate streams removed</dt>
              <dd>{formatNumber(report.duplicatesRemoved)}</dd>
            </div>
            {report.accountRowsSuperseded > 0 && (
              <div>
                <dt>Account-data streams already covered by extended history</dt>
                <dd>{formatNumber(report.accountRowsSuperseded)}</dd>
              </div>
            )}
            {report.invalidRows > 0 && (
              <div>
                <dt>Rows without a usable track or date</dt>
                <dd>{formatNumber(report.invalidRows)}</dd>
              </div>
            )}
            <div>
              <dt>Private details</dt>
              <dd>
                {report.sensitiveFieldsDropped
                  ? 'IP addresses and device details in the export were discarded while reading it.'
                  : 'No IP addresses or device details were found in the imported files.'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      <section className="panel">
        <h2>Calculation settings</h2>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={history.includePrivateSessions}
            onChange={(event) => setIncludePrivateSessions(event.target.checked)}
          />
          <span>
            Include plays from private sessions
            <span className="muted block">
              {formatNumber(privateCount)} streams in the saved history were played during a private session. Spotify
              leaves private-session listening out of its yearly recap.
            </span>
          </span>
        </label>
        <p className="muted">
          A stream counts as a play when it lasted at least 30 seconds. Listening time includes every stream.
          Streams are assigned to years using this device’s time zone.
        </p>
      </section>
    </div>
  )
}
