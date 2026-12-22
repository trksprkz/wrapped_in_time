import { formatNumber } from '../lib/format'

interface BarChartProps {
  data: { label: string; value: number; detail?: string; href?: never }[]
  ariaLabel: string
  onSelect?: (label: string) => void
}

export function BarChart({ data, ariaLabel, onSelect }: BarChartProps) {
  const max = Math.max(...data.map((point) => point.value), 1)

  return (
    <div className="bar-chart" role="img" aria-label={ariaLabel}>
      {data.map((point) => (
        <div className="bar-column" key={point.label}>
          <span className="bar-value">{point.value > 0 ? formatNumber(point.value) : ''}</span>
          <div className="bar-track">
            <button
              type="button"
              className={`bar-fill${point.value === 0 ? ' is-empty' : ''}`}
              style={{ height: `${point.value === 0 ? 2 : Math.max(4, (point.value / max) * 100)}%` }}
              title={point.detail ?? `${point.label}: ${formatNumber(point.value)}`}
              aria-label={point.detail ?? `${point.label}: ${formatNumber(point.value)}`}
              disabled={!onSelect}
              onClick={() => onSelect?.(point.label)}
            />
          </div>
          <span className="bar-label">{point.label}</span>
        </div>
      ))}
    </div>
  )
}
