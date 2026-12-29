import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { connectArtwork, disableArtwork, enableArtwork, getArtworkState, subscribeArtwork } from '../lib/artwork'
import { configuredClientId, getClientId, isValidClientId, redirectUri, saveClientId } from '../lib/spotify'
import { useHistory } from '../state/HistoryContext'

function ClientIdForm({ onCancel }: { onCancel: () => void }) {
  const [value, setValue] = useState(getClientId)
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const clientId = value.trim()
    if (!isValidClientId(clientId)) {
      setInvalid(true)
      return
    }
    saveClientId(clientId)
    void connectArtwork(clientId)
  }

  return (
    <form className="artwork-setup" onSubmit={submit}>
      <p className="muted">
        Artist photos need a Spotify developer app. Create one in the{' '}
        <a className="text-link" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
          Spotify Developer Dashboard
        </a>
        , add <code>{redirectUri()}</code> as a redirect URI, and paste its Client ID here. Do not enter the
        Client Secret.
      </p>
      <div className="artwork-actions">
        <input
          type="text"
          aria-label="Spotify Client ID"
          placeholder="Spotify Client ID"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setInvalid(false)
          }}
        />
        <button type="submit" className="button">
          Connect
        </button>
        <button type="button" className="button button-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {invalid && (
        <p className="error-message" role="alert">
          A Spotify Client ID is 32 letters and numbers.
        </p>
      )}
    </form>
  )
}

export function ArtworkControls({ hasAlbums }: { hasAlbums: boolean }) {
  const { history } = useHistory()
  const { enabled, connected, connecting, error } = useSyncExternalStore(subscribeArtwork, getArtworkState)
  const [setup, setSetup] = useState(false)

  if (history.isDemo) return null

  function connect() {
    const clientId = getClientId()
    if (clientId) void connectArtwork(clientId)
    else setSetup(true)
  }

  const canEditClient = !configuredClientId && !connected && !setup && getClientId() !== ''

  return (
    <section className="artwork-controls" aria-label="Spotify artwork">
      <div className="artwork-bar">
        <p className="muted">
          {!enabled ? (
            <>
              <strong>Show artist photos{hasAlbums ? ' and album covers' : ''}?</strong> To find them, your browser
              sends the track IDs and names in these lists to Spotify. Your full history stays on this device.
            </>
          ) : connected ? (
            <>
              Images from{' '}
              <a className="text-link" href="https://open.spotify.com" target="_blank" rel="noreferrer">
                Spotify
              </a>
              .
            </>
          ) : (
            <>
              {hasAlbums && (
                <>
                  Album covers from{' '}
                  <a className="text-link" href="https://open.spotify.com" target="_blank" rel="noreferrer">
                    Spotify
                  </a>
                  .{' '}
                </>
              )}
              Connect Spotify to load artist photos.
            </>
          )}
        </p>
        <div className="artwork-actions">
          {!connected && !setup && (
            <button type="button" className="button" disabled={connecting} onClick={connect}>
              {connecting ? 'Connecting…' : 'Connect Spotify'}
            </button>
          )}
          {!enabled && hasAlbums && !connecting && (
            <button type="button" className="button button-secondary" onClick={enableArtwork}>
              Album covers only
            </button>
          )}
          {canEditClient && !connecting && (
            <button type="button" className="link-button" onClick={() => setSetup(true)}>
              Change Client ID
            </button>
          )}
          {enabled && !connecting && (
            <button type="button" className="button button-secondary" onClick={disableArtwork}>
              {connected ? 'Disconnect and hide' : 'Hide images'}
            </button>
          )}
        </div>
      </div>
      {setup && !connecting && !connected && <ClientIdForm onCancel={() => setSetup(false)} />}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
