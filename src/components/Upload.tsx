import { useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useHistory } from '../state/HistoryContext'

export function Upload({ compact = false }: { compact?: boolean }) {
  const { importFiles, importing, importError, dismissImportError, loadDemo, history } = useHistory()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const navigate = useNavigate()

  async function handleFiles(fileList: FileList | null) {
    if (!fileList) return
    dismissImportError()
    const ok = await importFiles(Array.from(fileList))
    if (ok && !compact) navigate('/timeline')
    if (inputRef.current) inputRef.current.value = ''
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    void handleFiles(event.dataTransfer.files)
  }

  return (
    <div className="upload-block">
      <div
        className={`dropzone${dragging ? ' is-dragging' : ''}${importing ? ' is-busy' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          id={compact ? 'history-upload-compact' : 'history-upload'}
          className="visually-hidden"
          type="file"
          accept=".zip,.json,application/zip,application/json"
          multiple
          disabled={importing}
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <p className="dropzone-title">{importing ? 'Reading your history…' : 'Drop your Spotify export here'}</p>
        <p className="dropzone-hint">ZIP or JSON files. They are read on this device and are not uploaded.</p>
        <label className="button" htmlFor={compact ? 'history-upload-compact' : 'history-upload'}>
          {importing ? 'Importing…' : 'Choose files'}
        </label>
      </div>

      {importError && (
        <p className="error-message" role="alert">
          {importError}
        </p>
      )}

      {!compact && history.plays.length === 0 && (
        <p className="demo-prompt">
          Waiting for Spotify to prepare your export?{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              void loadDemo().then(() => navigate('/timeline'))
            }}
          >
            Explore with demo data
          </button>
        </p>
      )}
    </div>
  )
}
