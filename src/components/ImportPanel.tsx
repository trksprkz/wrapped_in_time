import { useState } from 'react'
import { ComingSoon, SourcePicker, type MusicSource } from './SourcePicker'
import { Upload } from './Upload'

export function ImportPanel({
  compact = false,
  onSourceChange,
}: {
  compact?: boolean
  onSourceChange?: (source: MusicSource) => void
}) {
  const [source, setSource] = useState<MusicSource>('spotify')

  function choose(next: MusicSource) {
    setSource(next)
    onSourceChange?.(next)
  }

  return (
    <div className="import-panel">
      <SourcePicker value={source} onChange={choose} />
      {source === 'spotify' ? (
        <Upload compact={compact} />
      ) : (
        <ComingSoon source={source} />
      )}
    </div>
  )
}
