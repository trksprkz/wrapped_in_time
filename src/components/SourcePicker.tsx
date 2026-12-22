export type MusicSource = 'spotify' | 'youtube' | 'apple'

interface SourceOption {
  id: MusicSource
  name: string
  detail: string
  available: boolean
}

const sources: SourceOption[] = [
  {
    id: 'spotify',
    name: 'Spotify',
    detail: 'Upload your streaming history',
    available: true,
  },
  {
    id: 'youtube',
    name: 'YouTube Music',
    detail: 'Import is not available yet',
    available: false,
  },
  {
    id: 'apple',
    name: 'Apple Music',
    detail: 'Import is not available yet',
    available: false,
  },
]

export function SourcePicker({
  value,
  onChange,
}: {
  value: MusicSource
  onChange: (source: MusicSource) => void
}) {
  return (
    <div className="source-picker" role="radiogroup" aria-label="Music service">
      {sources.map((source) => (
        <button
          key={source.id}
          type="button"
          role="radio"
          aria-checked={value === source.id}
          className={`source-option source-${source.id}${value === source.id ? ' is-selected' : ''}${source.available ? '' : ' is-soon'}`}
          onClick={() => onChange(source.id)}
        >
          <span className="source-name">{source.name}</span>
          <span className={`source-badge${source.available ? ' is-available' : ''}`}>
            {source.available ? 'Available' : 'Coming soon'}
          </span>
          <span className="source-detail">{source.detail}</span>
        </button>
      ))}
    </div>
  )
}

export function ComingSoon({ source }: { source: 'youtube' | 'apple' }) {
  const name = source === 'youtube' ? 'YouTube Music' : 'Apple Music'
  return (
    <div className="coming-soon" role="status">
      <p className="coming-soon-kicker">Coming soon</p>
      <h3>{name} import</h3>
      <p>
        Importing {name} history is not available yet. Spotify is the option you can use today.
      </p>
    </div>
  )
}
