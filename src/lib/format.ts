export function formatHours(ms: number): string {
  const hours = ms / 3_600_000
  if (hours >= 100) return `${Math.round(hours).toLocaleString()} h`
  if (hours >= 10) return `${hours.toFixed(0)} h`
  if (hours >= 1) return `${hours.toFixed(1)} h`
  const minutes = ms / 60_000
  return `${Math.round(minutes).toLocaleString()} min`
}

export function formatNumber(value: number): string {
  return value.toLocaleString()
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}

export function signedChange(from: number, to: number): string {
  const difference = to - from
  if (difference === 0) return 'No change'
  const sign = difference > 0 ? '+' : '−'
  return `${sign}${Math.abs(difference).toLocaleString()}`
}
