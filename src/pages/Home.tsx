import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ImportPanel } from '../components/ImportPanel'
import type { MusicSource } from '../components/SourcePicker'
import { formatDate, formatNumber } from '../lib/format'
import { useHistory } from '../state/HistoryContext'

export function Home() {
  const { ready, history, plays, allYears } = useHistory()
  const [source, setSource] = useState<MusicSource>('spotify')

  if (!ready) return <p className="muted page-status">Loading saved history…</p>
  if (history.plays.length > 0 && plays.length === 0) {
    return <Navigate to="/data" replace />
  }

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Your listening, year by year</p>
          <h1>See how your music changed over the years.</h1>
          <p className="lede">
            Spotify is available now: upload the streaming history it provides for your account. Years in Music
            turns it into a timeline of top artists and songs, side-by-side comparisons of any two years, and the
            story of each artist you listened to. YouTube Music and Apple Music are coming soon.
          </p>
          {history.plays.length > 0 ? (
            <div className="saved-card">
              <p>
                <strong>{formatNumber(plays.length)}</strong> music streams saved in this browser
                {allYears.length > 0 && (
                  <>
                    , from {allYears[0]} to {allYears[allYears.length - 1]}
                  </>
                )}
                .
              </p>
              {plays.length > 0 && (
                <p className="muted">
                  {formatDate(plays[0].endedAt)} – {formatDate(plays[plays.length - 1].endedAt)}
                </p>
              )}
              <div className="button-row">
                <Link className="button" to="/timeline">
                  Open timeline
                </Link>
                <Link className="button button-secondary" to="/compare">
                  Compare years
                </Link>
              </div>
            </div>
          ) : null}
        </div>

        <div className="hero-panel">
          <ImportPanel compact={history.plays.length > 0} onSourceChange={setSource} />
        </div>
      </section>

      <section className="why" aria-labelledby="why-title">
        <h2 id="why-title">Why this is useful</h2>
        <p className="why-lede">
          Spotify, YouTube Music, and Apple Music keep this year close. Previous years are harder to
          find, and a song you played all the time can slip out of memory.
        </p>
        <div className="why-grid">
          <article>
            <h3>Previous years get buried</h3>
            <p>
              Spotify’s yearly recap is a season, and older stories are difficult to reopen. YouTube
              Music keeps recent plays and recaps for some years. Apple Music Replay can show earlier
              years as highlights. Seeing what a past year actually sounded like, then comparing it
              with another year, still takes digging.
            </p>
          </article>
          <article>
            <h3>A song you forgot</h3>
            <p>
              There is a particular kind of nostalgia in finding a song you loved and lost track of.
              Search your history, see the year it belonged to, and follow how it rose and faded.
            </p>
          </article>
          <article>
            <h3>Your taste, year by year</h3>
            <p>
              Open any year for its top artists and songs, or put two years side by side and see what
              stayed, what arrived, and what you left behind.
            </p>
          </article>
        </div>
      </section>

      {source === 'spotify' ? (
      <section className="steps" aria-labelledby="steps-title">
        <h2 id="steps-title">How to get your Spotify history</h2>
        <ol className="step-list">
          <li>
            <span className="step-number">1</span>
            <div>
              <h3>Open Spotify’s privacy page</h3>
              <p>
                Go to{' '}
                <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noreferrer">
                  spotify.com/account/privacy
                </a>{' '}
                in a browser and sign in.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">2</span>
            <div>
              <h3>Request extended streaming history</h3>
              <p>
                Under “Download your data,” select <strong>Extended streaming history</strong>. It covers the
                lifetime of your account. The account data package includes only about the past year.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">3</span>
            <div>
              <h3>Confirm the request</h3>
              <p>Spotify emails you a confirmation link. The request starts after you confirm it.</p>
            </div>
          </li>
          <li>
            <span className="step-number">4</span>
            <div>
              <h3>Download and upload the ZIP</h3>
              <p>
                Spotify says preparation can take up to 30 days, and it often finishes sooner. When the email with
                your download arrives, upload the ZIP here.
              </p>
            </div>
          </li>
        </ol>
      </section>
      ) : null}

      <section className="privacy-note">
        <h2>Your file stays on your device</h2>
        <p>
          The export is opened and analyzed in your browser. IP addresses, device details, and your username are
          discarded while the file is read. The remaining music streams are saved only in this browser, and you can
          delete them at any time from the Data page. If you choose to show images, artist names from your top
          lists are sent to Wikimedia and some track IDs are sent to Spotify to find them.
        </p>
      </section>
    </div>
  )
}
